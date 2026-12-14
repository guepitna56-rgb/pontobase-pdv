import { DEFAULT_SETTINGS, getPresetProducts } from '../data/presets';
import {
  AuthSession,
  BackupPayload,
  CashShift,
  CustomerAccount,
  CustomerTransaction,
  DiscountCoupon,
  Product,
  Sale,
  SaleReturn,
  StoreSettings,
  UserAccount,
} from '../types/pos';
import {
  generateSalt,
  hashPassword,
  INITIAL_ADMIN_EMAIL,
  INITIAL_ADMIN_NAME,
  INITIAL_ADMIN_PASSWORD,
  isValidEmail,
  normalizeEmail,
  verifyPassword,
} from './auth';

const DB_NAME = 'pontobase_pdv_db';
const DB_VERSION = 4;
const LS_PREFIX = 'pontobase_pdv_';
const SESSION_STORAGE_KEY = 'pontobase_pdv_session_temp';

export const STORES = {
  KV: 'kv',
  SETTINGS: 'settings',
  PRODUCTS: 'products',
  SALES: 'sales',
  RETURNS: 'returns',
  SHIFTS: 'shifts',
  CUSTOMERS: 'customers',
  CUSTOMER_TRANSACTIONS: 'customer_transactions',
  COUPONS: 'coupons',
  USERS: 'users',
  SESSIONS: 'sessions',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

const LEGACY_KEYS = {
  SETTINGS: 'settings',
  PRODUCTS: 'products',
  SALES: 'sales',
  RETURNS: 'returns',
  SHIFTS: 'shifts',
  CUSTOMERS: 'customers',
  CUSTOMER_TRANSACTIONS: 'customer_transactions',
  COUPONS: 'coupons',
  INITIALIZED: 'initialized',
} as const;

interface SettingsRecord extends StoreSettings {
  id: 'store';
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORES.KV)) {
        db.createObjectStore(STORES.KV);
      }

      if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
        db.createObjectStore(STORES.SETTINGS, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(STORES.PRODUCTS)) {
        const productsStore = db.createObjectStore(STORES.PRODUCTS, { keyPath: 'id' });
        productsStore.createIndex('sku', 'sku', { unique: false });
        productsStore.createIndex('category', 'category', { unique: false });
        productsStore.createIndex('name', 'name', { unique: false });
        productsStore.createIndex('active', 'active', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.SALES)) {
        const salesStore = db.createObjectStore(STORES.SALES, { keyPath: 'id' });
        salesStore.createIndex('receiptNumber', 'receiptNumber', { unique: false });
        salesStore.createIndex('createdAt', 'createdAt', { unique: false });
        salesStore.createIndex('shiftId', 'shiftId', { unique: false });
        salesStore.createIndex('status', 'status', { unique: false });
        salesStore.createIndex('customerId', 'customerId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.RETURNS)) {
        const returnsStore = db.createObjectStore(STORES.RETURNS, { keyPath: 'id' });
        returnsStore.createIndex('saleId', 'saleId', { unique: false });
        returnsStore.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.SHIFTS)) {
        const shiftsStore = db.createObjectStore(STORES.SHIFTS, { keyPath: 'id' });
        shiftsStore.createIndex('status', 'status', { unique: false });
        shiftsStore.createIndex('openedAt', 'openedAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.CUSTOMERS)) {
        const customersStore = db.createObjectStore(STORES.CUSTOMERS, { keyPath: 'id' });
        customersStore.createIndex('name', 'name', { unique: false });
        customersStore.createIndex('documentId', 'documentId', { unique: false });
        customersStore.createIndex('active', 'active', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.CUSTOMER_TRANSACTIONS)) {
        const txStore = db.createObjectStore(STORES.CUSTOMER_TRANSACTIONS, { keyPath: 'id' });
        txStore.createIndex('customerId', 'customerId', { unique: false });
        txStore.createIndex('createdAt', 'createdAt', { unique: false });
        txStore.createIndex('saleId', 'saleId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.COUPONS)) {
        const couponsStore = db.createObjectStore(STORES.COUPONS, { keyPath: 'id' });
        couponsStore.createIndex('code', 'code', { unique: true });
        couponsStore.createIndex('active', 'active', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.USERS)) {
        const usersStore = db.createObjectStore(STORES.USERS, { keyPath: 'id' });
        usersStore.createIndex('email', 'email', { unique: true });
      }

      if (!db.objectStoreNames.contains(STORES.SESSIONS)) {
        db.createObjectStore(STORES.SESSIONS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

function readLocalStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`${LS_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`${LS_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore localStorage quota errors
  }
}

function removeLocalStorage(key: string): void {
  try {
    localStorage.removeItem(`${LS_PREFIX}${key}`);
  } catch {
    // Ignore localStorage errors
  }
}

async function idbGetAll<T>(storeName: StoreName, fallbackKey: string): Promise<T[]> {
  try {
    const db = await openDatabase();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocalStorage<T[]>(fallbackKey) ?? [];
  }
}

async function idbGetByKey<T>(
  storeName: StoreName,
  key: IDBValidKey,
  fallbackKey?: string
): Promise<T | null> {
  try {
    const db = await openDatabase();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return fallbackKey ? readLocalStorage<T>(fallbackKey) : null;
  }
}

async function idbPutRecord<T>(
  storeName: StoreName,
  record: T,
  fallbackKey?: string
): Promise<void> {
  if (fallbackKey) {
    writeLocalStorage(fallbackKey, record);
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback already written to localStorage
  }
}

async function idbDeleteRecord(
  storeName: StoreName,
  key: IDBValidKey,
  fallbackKey?: string
): Promise<void> {
  if (fallbackKey) {
    removeLocalStorage(fallbackKey);
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

async function idbReplaceAll<T>(
  storeName: StoreName,
  records: T[],
  fallbackKey: string
): Promise<void> {
  writeLocalStorage(fallbackKey, records);
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const record of records) {
        store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback already saved to localStorage
  }
}

async function legacyKvGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    if (!db.objectStoreNames.contains(STORES.KV)) return readLocalStorage<T>(key);
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORES.KV, 'readonly');
      const store = tx.objectStore(STORES.KV);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocalStorage<T>(key);
  }
}

export interface LoadedPosState {
  settings: StoreSettings;
  products: Product[];
  sales: Sale[];
  returns: SaleReturn[];
  shifts: CashShift[];
  customers: CustomerAccount[];
  customerTransactions: CustomerTransaction[];
  coupons: DiscountCoupon[];
}

let seedAdminPromise: Promise<UserAccount[]> | null = null;

async function ensureDefaultAdminUser(): Promise<UserAccount[]> {
  if (seedAdminPromise) return seedAdminPromise;

  seedAdminPromise = (async () => {
    const existingUsers = await idbGetAll<UserAccount>(STORES.USERS, 'users');
    if (existingUsers.length > 0) {
      return existingUsers;
    }

    const now = new Date().toISOString();
    const salt = generateSalt();
    const passwordHash = await hashPassword(INITIAL_ADMIN_PASSWORD, salt);

    const adminUser: UserAccount = {
      id: 'usr_admin_01',
      name: INITIAL_ADMIN_NAME,
      email: INITIAL_ADMIN_EMAIL,
      passwordHash,
      passwordSalt: salt,
      role: 'admin',
      active: true,
      mustChangePassword: true,
      createdAt: now,
      updatedAt: now,
    };

    await idbReplaceAll(STORES.USERS, [adminUser], 'users');
    return [adminUser];
  })();

  try {
    return await seedAdminPromise;
  } finally {
    seedAdminPromise = null;
  }
}

export async function loadPosState(): Promise<LoadedPosState> {
  await ensureDefaultAdminUser();

  const settingsRecord = await idbGetByKey<SettingsRecord>(
    STORES.SETTINGS,
    'store',
    LEGACY_KEYS.SETTINGS
  );

  if (settingsRecord) {
    const [products, sales, returns, shifts, customers, customerTransactions, coupons] =
      await Promise.all([
        idbGetAll<Product>(STORES.PRODUCTS, LEGACY_KEYS.PRODUCTS),
        idbGetAll<Sale>(STORES.SALES, LEGACY_KEYS.SALES),
        idbGetAll<SaleReturn>(STORES.RETURNS, LEGACY_KEYS.RETURNS),
        idbGetAll<CashShift>(STORES.SHIFTS, LEGACY_KEYS.SHIFTS),
        idbGetAll<CustomerAccount>(STORES.CUSTOMERS, LEGACY_KEYS.CUSTOMERS),
        idbGetAll<CustomerTransaction>(
          STORES.CUSTOMER_TRANSACTIONS,
          LEGACY_KEYS.CUSTOMER_TRANSACTIONS
        ),
        idbGetAll<DiscountCoupon>(STORES.COUPONS, LEGACY_KEYS.COUPONS),
      ]);

    const { id: _id, ...cleanSettings } = settingsRecord;
    return {
      settings: { ...DEFAULT_SETTINGS, ...cleanSettings },
      products,
      sales,
      returns,
      shifts,
      customers,
      customerTransactions,
      coupons,
    };
  }

  // Migrate from v1 KV store if present
  const legacyInitialized = await legacyKvGet<boolean>(LEGACY_KEYS.INITIALIZED);
  if (legacyInitialized) {
    const [
      legacySettings,
      legacyProducts,
      legacySales,
      legacyShifts,
      legacyCustomers,
      legacyCustomerTx,
    ] = await Promise.all([
      legacyKvGet<StoreSettings>(LEGACY_KEYS.SETTINGS),
      legacyKvGet<Product[]>(LEGACY_KEYS.PRODUCTS),
      legacyKvGet<Sale[]>(LEGACY_KEYS.SALES),
      legacyKvGet<CashShift[]>(LEGACY_KEYS.SHIFTS),
      legacyKvGet<CustomerAccount[]>(LEGACY_KEYS.CUSTOMERS),
      legacyKvGet<CustomerTransaction[]>(LEGACY_KEYS.CUSTOMER_TRANSACTIONS),
    ]);

    const migratedState: LoadedPosState = {
      settings: { ...DEFAULT_SETTINGS, ...(legacySettings ?? {}) },
      products: legacyProducts ?? [],
      sales: legacySales ?? [],
      returns: [],
      shifts: legacyShifts ?? [],
      customers: legacyCustomers ?? [],
      customerTransactions: legacyCustomerTx ?? [],
      coupons: [],
    };

    await Promise.all([
      saveSettings(migratedState.settings),
      saveProducts(migratedState.products),
      saveSales(migratedState.sales),
      saveShifts(migratedState.shifts),
      saveCustomers(migratedState.customers),
      saveCustomerTransactions(migratedState.customerTransactions),
      saveCoupons(migratedState.coupons),
    ]);

    return migratedState;
  }

  // Fresh database initialization (clean database with no sample products)
  const initialState: LoadedPosState = {
    settings: { ...DEFAULT_SETTINGS, presetApplied: 'vazio' },
    products: [],
    sales: [],
    returns: [],
    shifts: [],
    customers: [],
    customerTransactions: [],
    coupons: [],
  };

  await Promise.all([
    saveSettings(initialState.settings),
    saveProducts(initialState.products),
    saveSales(initialState.sales),
    saveShifts(initialState.shifts),
    saveCustomers(initialState.customers),
    saveCustomerTransactions(initialState.customerTransactions),
    saveCoupons(initialState.coupons),
  ]);

  return initialState;
}

export async function saveSettings(settings: StoreSettings): Promise<void> {
  const record: SettingsRecord = { ...settings, id: 'store' };
  await idbPutRecord(STORES.SETTINGS, record, LEGACY_KEYS.SETTINGS);
}

export async function saveProducts(products: Product[]): Promise<void> {
  await idbReplaceAll(STORES.PRODUCTS, products, LEGACY_KEYS.PRODUCTS);
}

export async function saveSales(sales: Sale[]): Promise<void> {
  await idbReplaceAll(STORES.SALES, sales, LEGACY_KEYS.SALES);
}

export async function saveReturns(returns: SaleReturn[]): Promise<void> {
  await idbReplaceAll(STORES.RETURNS, returns, LEGACY_KEYS.RETURNS);
}

export async function saveShifts(shifts: CashShift[]): Promise<void> {
  await idbReplaceAll(STORES.SHIFTS, shifts, LEGACY_KEYS.SHIFTS);
}

export async function saveCustomers(customers: CustomerAccount[]): Promise<void> {
  await idbReplaceAll(STORES.CUSTOMERS, customers, LEGACY_KEYS.CUSTOMERS);
}

export async function saveCustomerTransactions(transactions: CustomerTransaction[]): Promise<void> {
  await idbReplaceAll(
    STORES.CUSTOMER_TRANSACTIONS,
    transactions,
    LEGACY_KEYS.CUSTOMER_TRANSACTIONS
  );
}

export async function saveCoupons(coupons: DiscountCoupon[]): Promise<void> {
  await idbReplaceAll(STORES.COUPONS, coupons, LEGACY_KEYS.COUPONS);
}

// ============================================================================
// Authentication & Users
// ============================================================================

export async function getUsers(): Promise<UserAccount[]> {
  return ensureDefaultAdminUser();
}

export async function getUserById(userId: string): Promise<UserAccount | null> {
  const users = await ensureDefaultAdminUser();
  return users.find((u) => u.id === userId) ?? null;
}

export async function getUserByEmail(email: string): Promise<UserAccount | null> {
  const normalized = normalizeEmail(email);
  const users = await ensureDefaultAdminUser();
  return users.find((u) => normalizeEmail(u.email) === normalized) ?? null;
}

export async function hasDefaultAdminPending(): Promise<boolean> {
  const users = await ensureDefaultAdminUser();
  return users.some(
    (u) =>
      u.id === 'usr_admin_01' &&
      u.mustChangePassword &&
      normalizeEmail(u.email) === INITIAL_ADMIN_EMAIL
  );
}

export async function authenticateUser(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<{ user: UserAccount; session: AuthSession }> {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || !password) {
    throw new Error('Informe o e-mail e a senha.');
  }

  const users = await ensureDefaultAdminUser();
  const user = users.find((u) => normalizeEmail(u.email) === normalizedEmail);

  if (!user || !user.active) {
    throw new Error('E-mail ou senha inválidos.');
  }

  const valid = await verifyPassword(password, user.passwordSalt, user.passwordHash);
  if (!valid) {
    throw new Error('E-mail ou senha inválidos.');
  }

  const now = new Date().toISOString();
  const updatedUser: UserAccount = {
    ...user,
    lastLoginAt: now,
    updatedAt: now,
  };

  const nextUsers = users.map((u) => (u.id === updatedUser.id ? updatedUser : u));
  await idbReplaceAll(STORES.USERS, nextUsers, 'users');

  const session: AuthSession = {
    id: 'current',
    userId: updatedUser.id,
    email: updatedUser.email,
    name: updatedUser.name,
    role: updatedUser.role,
    rememberMe,
    loggedInAt: now,
  };

  if (rememberMe) {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }
    await idbPutRecord(STORES.SESSIONS, session, 'session');
  } else {
    await idbDeleteRecord(STORES.SESSIONS, 'current', 'session');
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      await idbPutRecord(STORES.SESSIONS, session, 'session');
    }
  }

  return { user: updatedUser, session };
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  try {
    const tempRaw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (tempRaw) {
      const parsed = JSON.parse(tempRaw) as AuthSession;
      if (parsed?.userId) return parsed;
    }
  } catch {
    // Ignore
  }

  const stored = await idbGetByKey<AuthSession>(STORES.SESSIONS, 'current', 'session');
  if (!stored?.userId) return null;

  const user = await getUserById(stored.userId);
  if (!user || !user.active) {
    await clearCurrentSession();
    return null;
  }

  return stored;
}

export async function clearCurrentSession(): Promise<void> {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
  await idbDeleteRecord(STORES.SESSIONS, 'current', 'session');
}

export async function updateUserCredentials(params: {
  userId: string;
  name: string;
  email: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<UserAccount> {
  const users = await ensureDefaultAdminUser();
  const target = users.find((u) => u.id === params.userId);
  if (!target) {
    throw new Error('Usuário não encontrado.');
  }

  const cleanName = params.name.trim();
  if (!cleanName) {
    throw new Error('Informe o nome do usuário.');
  }

  const cleanEmail = normalizeEmail(params.email);
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Informe um e-mail válido.');
  }

  const emailTaken = users.some(
    (u) => u.id !== target.id && normalizeEmail(u.email) === cleanEmail
  );
  if (emailTaken) {
    throw new Error('Este e-mail já está em uso por outro usuário.');
  }

  const changingEmail = cleanEmail !== normalizeEmail(target.email);
  const changingPassword = Boolean(params.newPassword && params.newPassword.length > 0);

  if (changingEmail || changingPassword) {
    if (!params.currentPassword) {
      throw new Error('Informe a senha atual para alterar o e-mail ou a senha.');
    }
    const validCurrent = await verifyPassword(
      params.currentPassword,
      target.passwordSalt,
      target.passwordHash
    );
    if (!validCurrent) {
      throw new Error('Senha atual incorreta.');
    }
  }

  let nextSalt = target.passwordSalt;
  let nextHash = target.passwordHash;
  let nextMustChangePassword = target.mustChangePassword;

  if (changingPassword) {
    if ((params.newPassword?.length ?? 0) < 6) {
      throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
    }
    nextSalt = generateSalt();
    nextHash = await hashPassword(params.newPassword!, nextSalt);
    nextMustChangePassword = false;
  } else if (changingEmail) {
    nextMustChangePassword = false;
  }

  const updated: UserAccount = {
    ...target,
    name: cleanName,
    email: cleanEmail,
    passwordSalt: nextSalt,
    passwordHash: nextHash,
    mustChangePassword: nextMustChangePassword,
    updatedAt: new Date().toISOString(),
  };

  const nextUsers = users.map((u) => (u.id === updated.id ? updated : u));
  await idbReplaceAll(STORES.USERS, nextUsers, 'users');

  // Keep active session in sync
  const currentSession = await getCurrentSession();
  if (currentSession && currentSession.userId === updated.id) {
    const syncedSession: AuthSession = {
      ...currentSession,
      email: updated.email,
      name: updated.name,
    };
    if (currentSession.rememberMe) {
      await idbPutRecord(STORES.SESSIONS, syncedSession, 'session');
    } else {
      try {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(syncedSession));
      } catch {
        // Ignore
      }
    }
  }

  return updated;
}

// ============================================================================
// Backup & Restore
// ============================================================================

export function buildBackupPayload(state: LoadedPosState, users?: UserAccount[]): BackupPayload {
  return {
    version: 5,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    products: state.products,
    sales: state.sales,
    returns: state.returns,
    shifts: state.shifts,
    customers: state.customers,
    customerTransactions: state.customerTransactions,
    coupons: state.coupons,
    ...(users ? { users } : {}),
  };
}

export async function restoreBackupPayload(payload: BackupPayload): Promise<LoadedPosState> {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.products)) {
    throw new Error('Arquivo de backup inválido.');
  }

  const mergedSettings: StoreSettings = {
    ...DEFAULT_SETTINGS,
    ...(payload.settings ?? {}),
    nextReceiptNumber: Math.max(
      1,
      Number(payload.settings?.nextReceiptNumber ?? DEFAULT_SETTINGS.nextReceiptNumber) || 1
    ),
  };

  const nextState: LoadedPosState = {
    settings: mergedSettings,
    products: payload.products ?? [],
    sales: Array.isArray(payload.sales) ? payload.sales : [],
    returns: Array.isArray(payload.returns) ? payload.returns : [],
    shifts: Array.isArray(payload.shifts) ? payload.shifts : [],
    customers: Array.isArray(payload.customers) ? payload.customers : [],
    customerTransactions: Array.isArray(payload.customerTransactions)
      ? payload.customerTransactions
      : [],
    coupons: Array.isArray(payload.coupons) ? payload.coupons : [],
  };

  const tasks: Promise<void>[] = [
    saveSettings(nextState.settings),
    saveProducts(nextState.products),
    saveSales(nextState.sales),
    saveReturns(nextState.returns),
    saveShifts(nextState.shifts),
    saveCustomers(nextState.customers),
    saveCustomerTransactions(nextState.customerTransactions),
    saveCoupons(nextState.coupons),
  ];

  if (Array.isArray(payload.users) && payload.users.length > 0) {
    tasks.push(idbReplaceAll(STORES.USERS, payload.users, 'users'));
  }

  await Promise.all(tasks);

  return nextState;
}

export interface DatabaseHealthReport {
  dbName: string;
  dbVersion: number;
  indexedDbAvailable: boolean;
  readWriteOk: boolean;
  localStorageAvailable: boolean;
  objectStores: string[];
  counts: {
    products: number;
    sales: number;
    shifts: number;
    customers: number;
    customerTransactions: number;
    coupons: number;
    users: number;
  };
  checkedAt: string;
  error?: string;
}

export async function inspectDatabaseHealth(): Promise<DatabaseHealthReport> {
  let localStorageAvailable = false;
  try {
    const probeKey = `${LS_PREFIX}health_probe`;
    localStorage.setItem(probeKey, 'ok');
    localStorageAvailable = localStorage.getItem(probeKey) === 'ok';
    localStorage.removeItem(probeKey);
  } catch {
    localStorageAvailable = false;
  }

  const checkedAt = new Date().toISOString();

  try {
    const db = await openDatabase();
    const objectStores = Array.from(db.objectStoreNames);

    // Real read/write probe on KV store
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.KV, 'readwrite');
      const store = tx.objectStore(STORES.KV);
      store.put(checkedAt, 'health_probe');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const [products, sales, shifts, customers, customerTransactions, coupons, users] =
      await Promise.all([
        idbGetAll<Product>(STORES.PRODUCTS, LEGACY_KEYS.PRODUCTS),
        idbGetAll<Sale>(STORES.SALES, LEGACY_KEYS.SALES),
        idbGetAll<CashShift>(STORES.SHIFTS, LEGACY_KEYS.SHIFTS),
        idbGetAll<CustomerAccount>(STORES.CUSTOMERS, LEGACY_KEYS.CUSTOMERS),
        idbGetAll<CustomerTransaction>(
          STORES.CUSTOMER_TRANSACTIONS,
          LEGACY_KEYS.CUSTOMER_TRANSACTIONS
        ),
        idbGetAll<DiscountCoupon>(STORES.COUPONS, LEGACY_KEYS.COUPONS),
        idbGetAll<UserAccount>(STORES.USERS, 'users'),
      ]);

    return {
      dbName: DB_NAME,
      dbVersion: db.version,
      indexedDbAvailable: true,
      readWriteOk: true,
      localStorageAvailable,
      objectStores,
      counts: {
        products: products.length,
        sales: sales.length,
        shifts: shifts.length,
        customers: customers.length,
        customerTransactions: customerTransactions.length,
        coupons: coupons.length,
        users: users.length,
      },
      checkedAt,
    };
  } catch (err) {
    return {
      dbName: DB_NAME,
      dbVersion: DB_VERSION,
      indexedDbAvailable: typeof indexedDB !== 'undefined',
      readWriteOk: false,
      localStorageAvailable,
      objectStores: [],
      counts: {
        products: 0,
        sales: 0,
        shifts: 0,
        customers: 0,
        customerTransactions: 0,
        coupons: 0,
        users: 0,
      },
      checkedAt,
      error: err instanceof Error ? err.message : 'Erro ao acessar IndexedDB.',
    };
  }
}
