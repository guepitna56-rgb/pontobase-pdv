import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  MonitorCheck,
  Moon,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import type { UpdateStatusPayload } from '../types/electron';
import { BackupPayload, StoreSettings, UserAccount } from '../types/pos';

interface SettingsViewProps {
  settings: StoreSettings;
  currentUser: UserAccount | null;
  appVersion: string;
  updateStatus: UpdateStatusPayload;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onUpdateSettings: (next: StoreSettings) => void;
  onUpdateCredentials: (params: {
    name: string;
    email: string;
    currentPassword?: string;
    newPassword?: string;
  }) => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  currentUser,
  appVersion,
  updateStatus,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onUpdateSettings,
  onUpdateCredentials,
  onExportBackup,
  onImportBackup,
}) => {
  const [draft, setDraft] = useState<StoreSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [accountName, setAccountName] = useState(currentUser?.name ?? '');
  const [accountEmail, setAccountEmail] = useState(currentUser?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountMessage, setAccountMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (currentUser) {
      setAccountName(currentUser.name);
      setAccountEmail(currentUser.email);
    }
  }, [currentUser]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...draft,
      storeName: draft.storeName.trim() || 'Minha Loja',
      operatorName: draft.operatorName.trim() || 'Operador 01',
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await onImportBackup(parsed);
      setDraft(parsed.settings);
      setBackupMessage({ ok: true, text: 'Backup restaurado com sucesso neste computador.' });
    } catch {
      setBackupMessage({ ok: false, text: 'Não foi possível ler o arquivo de backup (.json).' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountMessage(null);

    if (newPassword && newPassword !== confirmPassword) {
      setAccountMessage({ ok: false, text: 'A nova senha e a confirmação não conferem.' });
      return;
    }

    setAccountSaving(true);
    try {
      await onUpdateCredentials({
        name: accountName,
        email: accountEmail,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setAccountMessage({
        ok: true,
        text: 'Dados de acesso atualizados com sucesso no banco local.',
      });
    } catch (err) {
      setAccountMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Erro ao atualizar credenciais.',
      });
    } finally {
      setAccountSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Configurações do Estabelecimento
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Personalize o nome da loja, dados do cupom, operação do caixa e backup local
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Store & Receipt Form */}
        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Dados da Loja e Cupom
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Nome da Loja
              </label>
              <input
                type="text"
                required
                value={draft.storeName}
                onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                placeholder="Ex: Loja Central / Conveniência 24h / Boutique Sul"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                CNPJ ou CPF (opcional)
              </label>
              <input
                type="text"
                value={draft.documentId}
                onChange={(e) => setDraft({ ...draft, documentId: e.target.value })}
                placeholder="00.000.000/0001-00"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Telefone / WhatsApp
              </label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="(00) 00000-0000"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Endereço (impresso no cupom)
              </label>
              <input
                type="text"
                value={draft.address}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                placeholder="Rua Exemplo, 123 - Centro"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Operador Padrão
              </label>
              <input
                type="text"
                value={draft.operatorName}
                onChange={(e) => setDraft({ ...draft, operatorName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Próximo nº de Cupom
              </label>
              <input
                type="number"
                min={1}
                value={draft.nextReceiptNumber}
                onChange={(e) =>
                  setDraft({ ...draft, nextReceiptNumber: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Mensagem de rodapé do cupom
              </label>
              <input
                type="text"
                value={draft.receiptFooter}
                onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={draft.soundEnabled}
                onChange={(e) => setDraft({ ...draft, soundEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              Emitir sinal sonoro ao bipar código ou concluir venda
            </label>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={draft.allowNegativeStock}
                onChange={(e) => setDraft({ ...draft, allowNegativeStock: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              Permitir vender produtos com estoque zerado ou negativo
            </label>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <span className="text-xs text-emerald-600 dark:text-emerald-400">
              {savedNotice ? 'Alterações salvas localmente.' : ''}
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              <Check className="h-3.5 w-3.5" />
              Salvar Configurações
            </button>
          </div>
        </form>

        {/* Appearance & Local Data Backup */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Aparência da Interface
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Alterne entre modo claro ou escuro para conforto visual no balcão
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = { ...draft, theme: 'light' as const };
                  setDraft(next);
                  onUpdateSettings(next);
                }}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  settings.theme === 'light'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Claro
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = { ...draft, theme: 'dark' as const };
                  setDraft(next);
                  onUpdateSettings(next);
                }}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  settings.theme === 'dark'
                    ? 'border-slate-100 bg-slate-100 text-slate-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Escuro
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Aplicativo Local no Computador
              </h2>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                v{appVersion}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              O PontoBase PDV opera localmente neste computador com banco de dados próprio (IndexedDB) e verifica atualizações quando conectado à internet.
            </p>
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                <span className="flex items-center gap-2">
                  <MonitorCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Execução local dedicada
                </span>
              </div>

              {updateStatus.status === 'available' ? (
                <button
                  type="button"
                  onClick={onDownloadUpdate}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar atualização v{updateStatus.version}
                </button>
              ) : updateStatus.status === 'downloaded' ? (
                <button
                  type="button"
                  onClick={onInstallUpdate}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reiniciar e instalar v{updateStatus.version}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onCheckUpdates}
                  disabled={
                    updateStatus.status === 'checking' || updateStatus.status === 'downloading'
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      updateStatus.status === 'checking' ? 'animate-spin' : ''
                    }`}
                  />
                  {updateStatus.status === 'checking'
                    ? 'Verificando atualizações...'
                    : updateStatus.status === 'downloading'
                      ? `Baixando atualização (${updateStatus.percent ?? 0}%)...`
                      : 'Verificar atualizações'}
                </button>
              )}

              {updateStatus.status === 'not-available' && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {updateStatus.message || 'Você já está na versão mais recente.'}
                </p>
              )}
              {updateStatus.status === 'error' && (
                <p className="text-[11px] text-red-600 dark:text-red-400">
                  {updateStatus.message || 'Erro ao verificar atualizações.'}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Backup Local no Computador
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Todos os produtos, vendas e turnos ficam salvos localmente neste computador (IndexedDB). Exporte cópias de segurança periodicamente ou migre para outro PC.
            </p>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar Backup Completo (.json)
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Restaurar de Arquivo (.json)
              </button>
            </div>

            {backupMessage && (
              <p
                className={`mt-3 text-xs ${
                  backupMessage.ok
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {backupMessage.text}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Account & Security Section */}
      {currentUser && (
        <form
          onSubmit={handleAccountSubmit}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conta e Segurança (Login do PDV)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Altere o e-mail de acesso e a senha inicial salvos no banco de dados local
                </p>
              </div>
            </div>

            {currentUser.mustChangePassword && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                <AlertCircle className="h-3.5 w-3.5" />
                Usando credenciais iniciais padrão
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Nome do Usuário
              </label>
              <input
                type="text"
                required
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                E-mail de Login
              </label>
              <input
                type="email"
                required
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Senha Atual (para alterar e-mail ou senha)
              </label>
              <div className="relative">
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Digite sua senha atual"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => !prev)}
                  aria-label={showPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Nova Senha (opcional, mín. 6 caracteres)
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Deixe em branco para manter"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Confirmar Nova Senha
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a nova senha"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="text-xs">
              {accountMessage && (
                <span
                  className={
                    accountMessage.ok
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }
                >
                  {accountMessage.text}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={accountSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
            >
              <Check className="h-3.5 w-3.5" />
              {accountSaving ? 'Salvando...' : 'Atualizar Acesso'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
