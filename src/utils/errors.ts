export function errorCode(e: unknown): string {
  if (e && typeof e === 'object' && 'code' in e) {
    return String((e as { code: unknown }).code)
  }
  return ''
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/missing-email': 'Informe o e-mail.',
  'auth/user-disabled': 'Esta conta foi desativada.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests':
    'Muitas tentativas. Aguarde um pouco e tente novamente.',
  'auth/network-request-failed': 'Sem conexão. Verifique a internet.',
  'auth/requires-recent-login':
    'Por segurança, faça login novamente e tente de novo.',
  'auth/popup-closed-by-user':
    'A janela do Google foi fechada antes de concluir o login.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google.',
  'auth/cancelled-popup-request': 'Pedido de login cancelado. Tente novamente.',
  'auth/account-exists-with-different-credential':
    'Já existe uma conta com este e-mail usando outro método de login.',
  'auth/credential-already-in-use':
    'Este Google já está vinculado a outra conta.',
  'auth/provider-already-linked': 'Google já está vinculado nesta conta.',
  'auth/unauthorized-domain': 'Domínio não autorizado no Firebase.',
  'permission-denied': 'Você não tem permissão para esta ação.',
  'storage/unauthorized':
    'Envio não permitido. Use foto ou vídeo de até 100 MB.',
  'storage/retry-limit-exceeded':
    'O envio demorou demais. Verifique a internet e tente novamente.',
  unavailable: 'Sem conexão com o servidor. Tente novamente.',
}

/** Mensagem em português para erros do Firebase; nunca expõe texto técnico. */
export function friendlyError(e: unknown, fallback: string): string {
  return MESSAGES[errorCode(e).replace(/^firestore\//, '')] ?? fallback
}
