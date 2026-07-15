/*
 * Configuracao do backend (OPCIONAL).
 *
 * Deixe vazio para rodar em MODO DEMO (dados salvos no navegador).
 *
 * Para ativar o BACKEND REAL (Supabase), preencha os dois campos abaixo com os
 * dados do seu projeto (Project Settings -> API). A chave "anon" e publica por
 * design e pode ficar aqui; a seguranca vem das policies (RLS) do banco.
 *
 * Passo a passo completo no README (secao "Backend real com Supabase").
 */
window.SIESP_CONFIG = {
  supabaseUrl: '',        // ex.: https://SEUPROJETO.supabase.co
  supabaseAnonKey: '',    // ex.: eyJhbGciOiJI... (chave anon publica)
  bucket: 'materiais'     // nome do bucket de Storage para os arquivos
};
