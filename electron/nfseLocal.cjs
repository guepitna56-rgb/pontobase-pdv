const fs = require('node:fs');
const https = require('node:https');
const zlib = require('node:zlib');
const forge = require('node-forge');
const { SignedXml } = require('xml-crypto');

function getBaseUrl(environment) {
  return environment === 'production'
    ? 'https://sefin.nfse.gov.br/sefinnacional'
    : 'https://sefin.producaorestrita.nfse.gov.br/sefinnacional';
}

function getDanfseUrl(environment, accessKey) {
  const host =
    environment === 'production'
      ? 'https://adn.nfse.gov.br'
      : 'https://adn.producaorestrita.nfse.gov.br';
  return `${host}/danfse/${encodeURIComponent(accessKey)}`;
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractCnpjFromCert(cert) {
  const attrs = cert.subject?.attributes ?? [];
  for (const attr of attrs) {
    const val = String(attr.value ?? '');
    const match = val.match(/:(\d{14})\b/);
    if (match) return match[1];
  }
  const cn = attrs.find((a) => a.shortName === 'CN' || a.name === 'commonName')?.value ?? '';
  const cnMatch = String(cn).match(/\b(\d{14})\b/);
  return cnMatch ? cnMatch[1] : '';
}

function extractPfxCredentials(pfxPath, password) {
  if (!pfxPath || !fs.existsSync(pfxPath)) {
    throw new Error('Arquivo de certificado (.pfx) não encontrado no caminho informado.');
  }

  const pfxBuffer = fs.readFileSync(pfxPath);
  const pfxAsn1 = forge.asn1.fromDer(pfxBuffer.toString('binary'));
  let p12;
  try {
    p12 = forge.pkcs12.pkcs12FromAsn1(pfxAsn1, false, String(password ?? ''));
  } catch {
    throw new Error('Não foi possível abrir o certificado .pfx. Verifique se a senha está correta.');
  }

  const keyBags =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
      forge.pki.oids.pkcs8ShroudedKeyBag
    ] ||
    p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ||
    [];

  const certBags =
    p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];

  if (!keyBags.length || !keyBags[0].key || !certBags.length || !certBags[0].cert) {
    throw new Error('O arquivo .pfx não contém chave privada e certificado válidos.');
  }

  const privateKeyPem = forge.pki.privateKeyToPem(keyBags[0].key);
  const certObj = certBags[0].cert;
  const certPem = forge.pki.certificateToPem(certObj);
  const certBase64 = certPem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');

  const cn =
    certObj.subject?.getField('CN')?.value ||
    certObj.subject?.attributes?.[0]?.value ||
    'Certificado Digital';

  return {
    privateKeyPem,
    certPem,
    certBase64,
    subjectName: String(cn),
    cnpj: extractCnpjFromCert(certObj),
    validTo: certObj.validity?.notAfter ? certObj.validity.notAfter.toISOString() : undefined,
  };
}

function mtlsRequest(urlStr, method, creds, jsonBody) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const bodyText = jsonBody !== undefined ? JSON.stringify(jsonBody) : null;

    const options = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: `${parsed.pathname}${parsed.search}`,
      method,
      cert: creds.certPem,
      key: creds.privateKeyPem,
      headers: {
        Accept: 'application/json',
        ...(bodyText
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(bodyText),
            }
          : {}),
      },
      timeout: 30000,
    };

    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try {
          data = raw ? JSON.parse(raw) : null;
        } catch {
          data = raw;
        }
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode || 0,
          data,
        });
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido ao comunicar com a API Nacional NFS-e.'));
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (bodyText) {
      req.write(bodyText);
    }
    req.end();
  });
}

function signXmlEnveloped(xml, referenceTagName, creds) {
  const sig = new SignedXml({
    privateKey: creds.privateKeyPem,
    publicCert: creds.certPem,
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
  });

  sig.addReference({
    xpath: `//*[local-name(.)='${referenceTagName}']`,
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
  });

  sig.computeSignature(xml, {
    location: {
      reference: `//*[local-name(.)='${referenceTagName}']`,
      action: 'after',
    },
  });

  return sig.getSignedXml();
}

function formatIsoBrasilia(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const br = new Date(utcMs - 3 * 3600000);
  const y = br.getFullYear();
  const m = pad(br.getMonth() + 1);
  const d = pad(br.getDate());
  const hh = pad(br.getHours());
  const mm = pad(br.getMinutes());
  const ss = pad(br.getSeconds());
  return {
    dhEmi: `${y}-${m}-${d}T${hh}:${mm}:${ss}-03:00`,
    dCompet: `${y}-${m}-${d}`,
  };
}

function buildDpsXml(params) {
  const now = new Date();
  const { dhEmi, dCompet } = formatIsoBrasilia(now);
  const tpAmb = params.environment === 'production' ? '1' : '2';
  const codMun = String(params.cityCode || '').replace(/\D/g, '').padStart(7, '0').slice(0, 7);
  const cnpj = String(params.providerCnpj || '').replace(/\D/g, '').padStart(14, '0').slice(0, 14);
  const serieNum = String(params.serie || '1').replace(/\D/g, '') || '1';
  const serie5 = serieNum.padStart(5, '0').slice(-5);
  const nDpsNum = String(params.dpsNumber || 1).replace(/\D/g, '') || '1';
  const nDps15 = nDpsNum.padStart(15, '0').slice(-15);
  const infDpsId = `DPS${codMun}2${cnpj}${serie5}${nDps15}`;

  const opSimpNac = params.taxRegime === 'mei' ? '2' : '3';
  const vServ = (Number(params.valueCents || 0) / 100).toFixed(2);
  const cTribNac = String(params.serviceCode || '').replace(/\D/g, '').padStart(6, '0').slice(0, 6);
  const cNbs = String(params.nbsCode || '').replace(/\D/g, '');

  const takerDoc = String(params.takerDoc || '').replace(/\D/g, '');
  const takerName = String(params.takerName || '').trim();
  let tomaXml = '';
  if (takerDoc.length === 11 || takerDoc.length === 14) {
    const docTag = takerDoc.length === 14 ? `<CNPJ>${takerDoc}</CNPJ>` : `<CPF>${takerDoc}</CPF>`;
    tomaXml = `<toma>${docTag}${takerName ? `<xNome>${escapeXml(takerName)}</xNome>` : ''}</toma>`;
  } else if (takerName) {
    tomaXml = `<toma><xNome>${escapeXml(takerName)}</xNome></toma>`;
  }

  const regTribXml =
    opSimpNac === '2'
      ? `<regTrib><opSimpNac>2</opSimpNac><regEspTrib>0</regEspTrib></regTrib>`
      : `<regTrib><opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN><regEspTrib>0</regEspTrib></regTrib>`;

  const totTribXml =
    opSimpNac === '2'
      ? `<totTrib><indTotTrib>0</indTotTrib></totTrib>`
      : `<totTrib><pTotTribSN>${Number(params.simplesRate || 6).toFixed(2)}</pTotTribSN></totTrib>`;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00">` +
    `<infDPS Id="${infDpsId}">` +
    `<tpAmb>${tpAmb}</tpAmb>` +
    `<dhEmi>${dhEmi}</dhEmi>` +
    `<verAplic>PontoBasePDV_1.0</verAplic>` +
    `<serie>${serieNum}</serie>` +
    `<nDPS>${nDpsNum}</nDPS>` +
    `<dCompet>${dCompet}</dCompet>` +
    `<tpEmit>1</tpEmit>` +
    `<cLocEmi>${codMun}</cLocEmi>` +
    `<prest><CNPJ>${cnpj}</CNPJ>${regTribXml}</prest>` +
    tomaXml +
    `<serv><locPrest><cLocPrestacao>${codMun}</cLocPrestacao></locPrest>` +
    `<cServ><cTribNac>${cTribNac}</cTribNac>${cNbs.length === 9 ? `<cNBS>${cNbs}</cNBS>` : ''}<xDescServ>${escapeXml(params.description)}</xDescServ></cServ></serv>` +
    `<valores><vServPrest><vServ>${vServ}</vServ></vServPrest>` +
    `<trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun>${totTribXml}</trib></valores>` +
    `</infDPS></DPS>`;

  return { xml, infDpsId };
}

async function testLocalCertificate(params) {
  const creds = extractPfxCredentials(params.pfxPath, params.pfxPassword);
  const baseUrl = getBaseUrl(params.environment);
  try {
    const res = await mtlsRequest(`${baseUrl}/nfse/00000000000000000000000000000000000000000000000000`, 'GET', creds);
    return {
      ok: true,
      subjectName: creds.subjectName,
      cnpj: creds.cnpj,
      validTo: creds.validTo,
      httpStatus: res.status,
      message: `Certificado válido (${creds.subjectName}) e conexão mTLS com o governo confirmada.`,
    };
  } catch (err) {
    return {
      ok: false,
      subjectName: creds.subjectName,
      cnpj: creds.cnpj,
      validTo: creds.validTo,
      message: `Certificado lido (${creds.subjectName}), mas falhou ao conectar no governo: ${err.message}`,
    };
  }
}

async function emitLocalNfse(params) {
  const creds = extractPfxCredentials(params.pfxPath, params.pfxPassword);
  const providerCnpj =
    String(params.providerCnpj || '').replace(/\D/g, '') || creds.cnpj;
  if (providerCnpj.length !== 14) {
    throw new Error('CNPJ do prestador inválido (14 dígitos) e não encontrado no certificado.');
  }

  const { xml, infDpsId } = buildDpsXml({
    ...params,
    providerCnpj,
  });

  const signedXml = signXmlEnveloped(xml, 'infDPS', creds);
  const dpsXmlGZipB64 = zlib.gzipSync(Buffer.from(signedXml, 'utf8')).toString('base64');

  const baseUrl = getBaseUrl(params.environment);
  const res = await mtlsRequest(`${baseUrl}/nfse`, 'POST', creds, { dpsXmlGZipB64 });

  const body = res.data && typeof res.data === 'object' ? res.data : {};
  const accessKey = body.chaveAcesso || body.chNFSe || undefined;
  const nfseNumber = body.nNFSe || body.numero || undefined;
  const erros = Array.isArray(body.erros)
    ? body.erros.map((e) => e.Descricao || e.Mensagem || JSON.stringify(e))
    : body.mensagem
      ? [String(body.mensagem)]
      : [];

  return {
    ok: res.ok && Boolean(accessKey),
    status: res.status,
    id: infDpsId,
    nfseNumber: nfseNumber ? String(nfseNumber) : undefined,
    accessKey: accessKey ? String(accessKey) : undefined,
    pdfUrl: accessKey ? getDanfseUrl(params.environment, accessKey) : undefined,
    errors: erros,
    raw: body,
  };
}

async function cancelLocalNfse(params) {
  const creds = extractPfxCredentials(params.pfxPath, params.pfxPassword);
  const accessKey = String(params.accessKey || '').trim();
  if (!accessKey) {
    throw new Error('Chave de acesso da NFS-e não encontrada para cancelamento.');
  }
  const cnpj =
    String(params.providerCnpj || '').replace(/\D/g, '') || creds.cnpj;
  const { dhEmi } = formatIsoBrasilia(new Date());
  const tpAmb = params.environment === 'production' ? '1' : '2';
  const eventId = `PRE${accessKey}101101001`;
  const motivo = String(params.reason || 'Cancelamento de venda no PDV').slice(0, 255).padEnd(15, '.');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<pedRegEvento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00">` +
    `<infPedReg Id="${eventId}">` +
    `<tpAmb>${tpAmb}</tpAmb>` +
    `<verAplic>PontoBasePDV_1.0</verAplic>` +
    `<dhEvento>${dhEmi}</dhEvento>` +
    `<CNPJAutor>${cnpj}</CNPJAutor>` +
    `<chNFSe>${accessKey}</chNFSe>` +
    `<nPedRegEvento>1</nPedRegEvento>` +
    `<e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>2</cMotivo><xMotivo>${escapeXml(motivo)}</xMotivo></e101101>` +
    `</infPedReg></pedRegEvento>`;

  const signedXml = signXmlEnveloped(xml, 'infPedReg', creds);
  const pedidoRegistroEventoXmlGZipB64 = zlib
    .gzipSync(Buffer.from(signedXml, 'utf8'))
    .toString('base64');

  const baseUrl = getBaseUrl(params.environment);
  const res = await mtlsRequest(
    `${baseUrl}/nfse/${encodeURIComponent(accessKey)}/eventos`,
    'POST',
    creds,
    { pedidoRegistroEventoXmlGZipB64 }
  );

  return {
    ok: res.ok,
    status: res.status,
    data: res.data,
  };
}

module.exports = {
  testLocalCertificate,
  emitLocalNfse,
  cancelLocalNfse,
};
