import { formatReceiptNumber } from './format';
import { NfseRecord, NfseSettings, Sale } from '../types/pos';

export const DEFAULT_NFSE_SETTINGS: NfseSettings = {
  enabled: false,
  environment: 'homologation',
  pfxPath: '',
  pfxPassword: '',
  providerCnpj: '',
  cityCode: '',
  taxRegime: 'simples',
  simplesRate: 6,
  dpsSerie: '1',
  nextDpsNumber: 1,
  defaultServiceCode: '080201',
  defaultNbsCode: '',
};

export async function testNfseConnection(
  nfse: NfseSettings
): Promise<{ ok: boolean; cnpj?: string; message: string }> {
  if (!window.electronNfse?.testLocal) {
    return {
      ok: false,
      message: 'A emissão local com certificado .pfx funciona no aplicativo desktop instalado (.exe).',
    };
  }
  if (!nfse.pfxPath.trim()) {
    return { ok: false, message: 'Selecione o arquivo do Certificado Digital A1 (.pfx).' };
  }
  return window.electronNfse.testLocal({
    pfxPath: nfse.pfxPath.trim(),
    pfxPassword: nfse.pfxPassword,
    environment: nfse.environment,
  });
}

function buildSaleDescription(sale: Sale): string {
  const itemsText = sale.items
    .map((item) => `${item.quantity}x ${item.name}${item.variant ? ` (${item.variant})` : ''}`)
    .join(', ');
  const cupom = formatReceiptNumber(sale.receiptNumber);
  return `${itemsText} — Cupom ${cupom}`.slice(0, 2000);
}

export async function emitNfseForSale(
  sale: Sale,
  nfse: NfseSettings,
  storeDocumentId = ''
): Promise<NfseRecord> {
  if (!window.electronNfse?.emitLocal) {
    throw new Error(
      'A emissão direta com certificado A1 (.pfx) requer o aplicativo desktop (.exe).'
    );
  }
  if (!nfse.pfxPath.trim()) {
    throw new Error('Selecione o arquivo do Certificado Digital A1 (.pfx) em Configurações.');
  }

  const serviceCode = nfse.defaultServiceCode.replace(/\D/g, '');
  if (serviceCode.length !== 6) {
    throw new Error('O Código de Tributação Nacional deve ter 6 dígitos.');
  }

  const cityCode = nfse.cityCode.replace(/\D/g, '');
  if (cityCode.length !== 7) {
    throw new Error('Informe o Código IBGE do município com 7 dígitos em Configurações.');
  }

  const res = await window.electronNfse.emitLocal({
    pfxPath: nfse.pfxPath.trim(),
    pfxPassword: nfse.pfxPassword,
    environment: nfse.environment,
    providerCnpj: nfse.providerCnpj || storeDocumentId,
    cityCode,
    taxRegime: nfse.taxRegime,
    simplesRate: nfse.simplesRate,
    serie: nfse.dpsSerie || '1',
    dpsNumber: Math.max(1, Number(nfse.nextDpsNumber) || 1),
    serviceCode,
    nbsCode: nfse.defaultNbsCode.replace(/\D/g, ''),
    description: buildSaleDescription(sale),
    valueCents: Math.max(1, Math.round(sale.total * 100)),
    takerName: sale.customerName,
    takerDoc: sale.customerDoc,
  });

  const now = new Date().toISOString();

  return {
    id: res.id || sale.id,
    status: res.ok ? 'issued' : 'rejected',
    nfseNumber: res.nfseNumber,
    accessKey: res.accessKey,
    pdfUrl: res.pdfUrl,
    ...(res.errors && res.errors.length > 0 ? { errors: res.errors } : {}),
    updatedAt: now,
  };
}

export async function cancelNfseForSale(
  sale: Sale,
  nfse: NfseSettings,
  storeDocumentId = '',
  reason = 'Venda cancelada e serviço não prestado ao cliente'
): Promise<NfseRecord> {
  if (!window.electronNfse?.cancelLocal) {
    throw new Error(
      'O cancelamento direto com certificado A1 (.pfx) requer o aplicativo desktop (.exe).'
    );
  }
  if (!sale.nfse?.accessKey) {
    throw new Error('Esta nota não possui chave de acesso para cancelamento.');
  }

  const res = await window.electronNfse.cancelLocal({
    pfxPath: nfse.pfxPath.trim(),
    pfxPassword: nfse.pfxPassword,
    environment: nfse.environment,
    providerCnpj: nfse.providerCnpj || storeDocumentId,
    accessKey: sale.nfse.accessKey,
    reason,
  });

  if (!res.ok) {
    throw new Error(`Falha ao cancelar NFS-e na API Nacional (HTTP ${res.status}).`);
  }

  return {
    ...sale.nfse,
    status: 'canceled',
    updatedAt: new Date().toISOString(),
  };
}
