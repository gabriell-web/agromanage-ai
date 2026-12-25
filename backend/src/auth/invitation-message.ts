export function invitationMessage() {
  const subject = 'Você recebeu um convite no AgroManage AI';
  const intro =
    'Alguém convidou você para acompanhar uma roça. Abra o AgroManage AI e entre com o endereço que recebeu este convite.';
  const signup =
    'Se ainda não tiver conta, crie uma com este e-mail e confirme o endereço.';
  const action =
    'Em Minhas roças, abra Convites. Confira quem convidou você e a permissão oferecida antes de aceitar ou recusar.';
  const note =
    'O convite vale por 7 dias. Se não reconhecer o convite, ignore esta mensagem. Nunca compartilhe sua senha ou seu código de confirmação.';
  return {
    subject,
    text: [subject, intro, signup, action, note].join('\n\n'),
    attachments: [],
    html: `<!doctype html><html lang="pt-BR"><body style="background:#f7f5ed;color:#18332a;font:16px/1.5 Arial,sans-serif;padding:18px">
 <div style="max-width:500px;margin:auto;background:white;border-radius:18px;overflow:hidden">
 <div style="background:#18332a;padding:24px;color:#fff"><b>AgroManage AI</b><h1 style="font-size:26px;margin-bottom:0">Você recebeu um convite</h1></div>
 <div style="padding:24px"><p>${intro}</p><p>${signup}</p><p style="background:#ebf0e7;padding:16px;border-radius:12px">${action}</p><p style="font-size:14px;color:#52645b">${note}</p></div></div></body></html>`,
  };
}
