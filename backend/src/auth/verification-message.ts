import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const logo = fileURLToPath(
  new URL('../../../assets/logo-agromanage-ai.png', import.meta.url),
);

export function verificationMessage(
  code: string,
  preview = false,
  recovery = false,
) {
  if (!/^[0-9]{6}$/.test(code)) throw new Error('Código inválido.');
  const subject = recovery
    ? 'Redefina sua senha do AgroManage AI'
    : preview
      ? 'Seu primeiro e-mail do AgroManage AI chegou!'
      : 'Confirme seu e-mail no AgroManage AI';
  const title = recovery
    ? 'Redefina sua senha'
    : preview
      ? 'Olá, Gabriel!'
      : 'Confirme seu e-mail';
  const intro = recovery
    ? 'Digite o código abaixo no AgroManage AI e escolha sua nova senha.'
    : preview
      ? 'Da primeira linha de código até sua caixa de entrada. É assim que os produtores vão receber o código de confirmação do AgroManage AI.'
      : 'Volte ao AgroManage AI e digite os seis números abaixo para confirmar seu cadastro.';
  const label = preview ? 'CÓDIGO DE EXEMPLO' : 'SEU CÓDIGO';
  const caption = preview
    ? 'Apenas uma demonstração. Nenhuma ação necessária.'
    : 'Válido por 10 minutos. Use somente no aplicativo.';
  const note = recovery
    ? 'Não compartilhe este código. Se você não solicitou a troca, ignore este e-mail. Sua senha continuará a mesma.'
    : preview
      ? 'Este teste não cria uma conta. No cadastro real, cada código vale por 10 minutos e só pode ser usado uma vez.'
      : 'Não compartilhe este código. Se você não iniciou o cadastro, ignore esta mensagem.';
  const hasLogo = existsSync(logo);
  const brand = hasLogo
    ? '<img src="cid:logo@agromanage" width="204" height="68" alt="AgroManage AI" style="display:block;margin:auto;border:0;max-width:100%;height:auto">'
    : 'AgroManage AI';
  return {
    subject,
    text: [
      title,
      intro,
      label,
      code,
      caption,
      note,
      'AgroManage AI · Gestão financeira no campo',
    ].join('\n\n'),
    attachments: hasLogo
      ? [{ filename: 'agromanage.png', path: logo, cid: 'logo@agromanage' }]
      : [],
    html: `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f7f5ed;font-family:Arial,sans-serif;color:#18332a">
<div style="display:none;max-height:0;overflow:hidden">${preview ? 'Uma prévia da experiência de cadastro dos produtores.' : 'Seu código de confirmação vale por 10 minutos.'}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f7f5ed"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:520px;border:1px solid #d6dfd5;border-radius:20px;overflow:hidden">
<tr><td align="center" style="padding:15px 20px;color:#18332a;font-size:24px;font-weight:bold">${brand}</td></tr>
<tr><td bgcolor="#18332a" style="padding:26px 25px 28px;color:#ffffff">
<div style="font-size:11px;font-weight:bold;letter-spacing:2px;color:#d2e8ba">${preview ? 'PRIMEIRO ENVIO  /  TESTE' : recovery ? 'RECUPERAÇÃO DE SENHA' : 'CADASTRO'}</div>
<h1 style="margin:12px 0 10px;font-size:28px;line-height:34px">${title}</h1>
<p style="margin:0;color:#f1f6ed;font-size:16px;line-height:24px">${intro}</p></td></tr>
<tr><td style="padding:24px 20px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td bgcolor="#ebf0e7" align="center" style="padding:22px 12px;border-radius:14px;color:#18332a">
<div style="font-size:11px;letter-spacing:2px;color:#236547;font-weight:bold">${label}</div>
<div style="font:bold 34px/54px 'Courier New',monospace;letter-spacing:5px;padding-left:5px;white-space:nowrap">${code}</div>
<div style="font-size:14px;line-height:21px;color:#365747">${caption}</div>
</td></tr></table>
<p style="font-size:14px;line-height:21px;color:#52645b;margin:20px 3px 0">${note}</p>
</td></tr></table>
<p style="font-size:12px;line-height:18px;margin:17px 0;color:#52645b">AgroManage AI &nbsp;·&nbsp; Gestão financeira no campo</p>
</td></tr></table></body></html>`,
  };
}
