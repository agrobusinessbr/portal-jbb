// Configuração do Portal JBB
window.PORTAL = {
  // Cole aqui o endereço do App da Web do Google Apps Script (termina em /exec).
  // Enquanto estiver vazio, o portal roda em modo de demonstração, com dados fictícios.
  API_URL: "https://script.google.com/macros/s/AKfycbyruZQXFHApEtTUBDjLWSZuWX0onx1L5NLjLCLALspxMC8671F5aY6RV_am1NN44VItVg/exec",
  // WhatsApp do escritório, só números com 55 e DDD. Vazio = botão escondido.
  WHATSAPP: "5563992621212",
  // Nome de quem atende, mostrado no botão.
  CONTATO: "Eng. Fred Anders"
};
// Endereço com ?demo no fim: abre a demonstração com dados fictícios, sem tocar na planilha.
if (/[?&]demo\b/.test(location.search)) window.PORTAL.API_URL = "";
