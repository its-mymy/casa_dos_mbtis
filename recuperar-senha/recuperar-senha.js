(() => {
  "use strict";

  const SUPABASE_URL = "https://lhhoqahzpuohhhnbwgfp.supabase.co";
  // Publishable key: intended for browser use. Never place service_role or SMTP secrets here.
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FTie2ELWKBc4Tz9r5fZuTw_izSaEHao";
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", storage: window.localStorage }
  });

  const requestView = document.getElementById("request-view");
  const passwordView = document.getElementById("password-view");
  const successView = document.getElementById("success-view");
  const requestForm = document.getElementById("request-form");
  const passwordForm = document.getElementById("password-form");
  const requestFeedback = document.getElementById("request-feedback");
  const passwordFeedback = document.getElementById("password-feedback");
  const requestButton = document.getElementById("request-button");
  const saveButton = document.getElementById("save-button");

  function showPasswordForm() {
    requestView.hidden = true;
    passwordView.hidden = false;
    successView.hidden = true;
  }

  function showSuccess() {
    requestView.hidden = true;
    passwordView.hidden = true;
    successView.hidden = false;
    // Remove recovery tokens from the visible URL after the session has been established.
    history.replaceState({}, document.title, window.location.pathname);
  }

  async function initializeRecovery() {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const authError = hash.get("error_description") || query.get("error_description");
    const isRecoveryLink = hash.get("type") === "recovery" || query.get("type") === "recovery";
    if (authError) {
      requestFeedback.textContent = "Este link não é válido ou expirou. Solicite uma nova recuperação.";
      return;
    }

    // Register the listener first: Supabase may emit PASSWORD_RECOVERY while consuming the URL token.
    let recoveryAuthorized = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, sessionNow) => {
      if (event === "PASSWORD_RECOVERY" && sessionNow) {
        recoveryAuthorized = true;
        showPasswordForm();
      }
    });

    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) {
      subscription.unsubscribe();
      requestFeedback.textContent = "Não foi possível validar o link. Solicite uma nova recuperação.";
      return;
    }

    // Do not treat an unrelated, previously stored login session as proof of a password-reset link.
    if (session && (isRecoveryLink || recoveryAuthorized)) {
      recoveryAuthorized = true;
      showPasswordForm();
    }
  }

  requestForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const identifier = document.getElementById("identifier").value.trim();
    if (!identifier) return;
    requestButton.disabled = true;
    requestButton.textContent = "ENVIANDO...";
    requestFeedback.textContent = "";
    try {
      const response = await fetch(SUPABASE_URL + "/functions/v1/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ identifier, platform: "web" })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar a solicitação.");
      requestFeedback.textContent = result.message || "Se os dados corresponderem a uma conta, enviaremos as instruções de recuperação.";
      requestForm.reset();
    } catch (error) {
      requestFeedback.textContent = error.message || "Erro ao solicitar recuperação. Tente novamente.";
    } finally {
      requestButton.disabled = false;
      requestButton.textContent = "ENVIAR LINK DE RECUPERAÇÃO";
    }
  });

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = document.getElementById("new-password").value;
    const confirmation = document.getElementById("confirm-password").value;
    if (password.length < 8) {
      passwordFeedback.textContent = "A senha precisa ter pelo menos 8 caracteres.";
      return;
    }
    if (password !== confirmation) {
      passwordFeedback.textContent = "As senhas não coincidem.";
      return;
    }
    saveButton.disabled = true;
    saveButton.textContent = "SALVANDO...";
    passwordFeedback.textContent = "";
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("O link expirou ou já foi utilizado. Solicite uma nova recuperação.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      passwordForm.reset();
      showSuccess();
    } catch (error) {
      passwordFeedback.textContent = error.message || "Não foi possível atualizar a senha.";
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "SALVAR NOVA SENHA";
    }
  });

  initializeRecovery();
})();
