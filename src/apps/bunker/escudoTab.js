/**
 * Búnker IA — Pestaña "Escudo" (Herramientas de Ciberseguridad 100% ligeras, costo $0):
 * 1) Detector Anti-Phishing (URLhaus pasivo + heurísticas + Gemini IA)
 * 2) Foto Limpia (Borrado EXIF/GPS 100% local vía Canvas)
 * 3) Bóveda Cifrada (AES-256-GCM + PBKDF2 100% local vía Web Crypto API)
 * 4) Visor de QR Seguro (Cámara o captura -> muestra URL real antes de abrir + auto-escaneo)
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { escapeHTML } from '../../core/utils.js';
import { renderProBannerHtml, bindShopTriggers } from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const TOOL_TABS = [
  { id: 'phishing', icon: '🔍', label: 'Links' },
  { id: 'exif', icon: '🖼️', label: 'Foto' },
  { id: 'vault', icon: '🔐', label: 'AES' },
  { id: 'qr', icon: '📷', label: 'QR' },
];

const SAMPLE_SCAM =
  'Correo Argentino: Tu paquete está retenido en aduana. Pagá el arancel en 24hs en http://correo-aduana-ar.xyz/pagar o será devuelto.';

// ============================================================================
// UTILIDADES CRIPTOGRÁFICAS LOCALES (AES-256-GCM + PBKDF2)
// ============================================================================
function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64.trim());
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

async function deriveAesKey(password, salt) {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return window.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptAes256(plainText, password) {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plainText)
  );
  const cipherBytes = new Uint8Array(cipherBuf);
  const packed = new Uint8Array(16 + 12 + cipherBytes.length);
  packed.set(salt, 0);
  packed.set(iv, 16);
  packed.set(cipherBytes, 28);
  return `F3NIX-AES256:${bytesToBase64(packed)}`;
}

async function decryptAes256(payload, password) {
  const clean = String(payload || '').trim().replace(/^F3NIX-AES256:/i, '');
  const packed = base64ToBytes(clean);
  if (packed.length < 32) throw new Error('Formato cifrado inválido.');
  const salt = packed.slice(0, 16);
  const iv = packed.slice(16, 28);
  const cipherBytes = packed.slice(28);
  const key = await deriveAesKey(password, salt);
  const plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
  return new TextDecoder().decode(plainBuf);
}

// Detector liviano de bloque EXIF/GPS en buffer JPEG/PNG
function inspectImageMetadata(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  let hasExif = false;
  let hasGpsHint = false;
  const maxScan = Math.min(bytes.length, 65536);
  // Buscar firma "Exif\0\0" (0x45 0x78 0x69 0x66)
  for (let i = 0; i < maxScan - 4; i += 1) {
    if (bytes[i] === 0x45 && bytes[i + 1] === 0x78 && bytes[i + 2] === 0x69 && bytes[i + 3] === 0x66) {
      hasExif = true;
      break;
    }
  }
  if (hasExif) {
    const snippet = new TextDecoder('latin1').decode(bytes.slice(0, maxScan));
    if (/GPS|iPhone|Samsung|Xiaomi|Motorola|Pixel|Canon|Nikon/i.test(snippet)) {
      hasGpsHint = true;
    }
  }
  return { hasExif, hasGpsHint };
}

export function renderEscudoTab(stage, bunkerCtx, opts = {}) {
  const ctx = bunkerCtx.hubCtx;
  let activeTool = ['phishing', 'exif', 'vault', 'qr'].includes(opts.tool) ? opts.tool : 'phishing';
  let prefillPhishing = opts.prefillText || '';
  let cameraStream = null;
  let qrScanInterval = null;
  let cleanPhotoUrl = null;

  function stopCamera() {
    if (qrScanInterval) {
      clearInterval(qrScanInterval);
      qrScanInterval = null;
    }
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      cameraStream = null;
    }
  }

  function revokeCleanPhoto() {
    if (cleanPhotoUrl) {
      try {
        URL.revokeObjectURL(cleanPhotoUrl);
      } catch {}
      cleanPhotoUrl = null;
    }
  }

  function render() {
    stopCamera();
    const p = ctx.state.profile || {};

    stage.innerHTML = `
      <div class="screen-enter space-y-3">
        <!-- Selector de 4 Herramientas de Ciberseguridad -->
        <div class="grid grid-cols-4 gap-1.5">
          ${TOOL_TABS.map(
            (t) => `
            <button type="button" data-esc-tool="${t.id}"
              class="py-2 px-1 rounded-xl text-[11px] font-extrabold transition flex flex-col items-center justify-center gap-0.5 ${
                activeTool === t.id
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/45 shadow-sm'
                  : 'glass-subtle text-slate-400 hover:text-white'
              }">
              <span class="text-sm">${t.icon}</span>
              <span>${t.label}</span>
            </button>
          `
          ).join('')}
        </div>

        <div id="escudo-tool-body" class="space-y-3"></div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Escudo Total sin límites · F3nix PRO',
                perk: 'Análisis Anti-Phishing IA ilimitados para vos y tus grupos familiares.',
              })
            : ''
        }
      </div>
    `;

    bindShopTriggers(stage, ctx);
    stage.querySelectorAll('[data-esc-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        activeTool = btn.dataset.escTool;
        render();
      });
    });

    const body = stage.querySelector('#escudo-tool-body');
    if (activeTool === 'phishing') renderPhishingTool(body);
    else if (activeTool === 'exif') renderExifTool(body);
    else if (activeTool === 'vault') renderVaultTool(body);
    else renderQrTool(body);
  }

  // ---- 1. DETECTOR ANTI-PHISHING (URLhaus + Heurísticas + Gemini IA) ----
  function renderPhishingTool(body) {
    const p = ctx.state.profile || {};
    const quotaText = p.isPro ? '∞ PRO' : `${p.escudoScansRemaining ?? 3}/${p.escudoScansLimit ?? 3} hoy`;

    body.innerHTML = `
      <div class="glass-shield rounded-2xl p-3.5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-sm font-extrabold text-white">🔍 Detector Anti-Phishing</h3>
            <p class="text-[11px] text-sky-200/80">Cruza listas negras URLhaus + análisis IA</p>
          </div>
          <span id="bk-phish-quota" class="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/35">
            ${quotaText}
          </span>
        </div>

        <textarea id="bk-phish-input" rows="3" maxlength="1800"
          placeholder="Pegá un enlace sospechoso, SMS bancario o mensaje de WhatsApp..."
          class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-sky-400 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 outline-none resize-none leading-snug">${escapeHTML(prefillPhishing)}</textarea>

        <div class="flex items-center justify-between gap-2">
          <button id="bk-phish-demo" type="button"
            class="text-[10px] font-bold px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-200 border border-rose-400/30">
            🔴 Probar SMS trampa
          </button>
          <button id="bk-phish-run" type="button"
            class="btn-hero-shield px-4 py-2 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
            🛡️ Analizar ahora
          </button>
        </div>

        ${
          !p.isPro
            ? `<button id="bk-phish-ad" type="button"
                class="w-full py-2 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[11px] font-extrabold transition">
                🎬 Sumar +2 análisis gratis (anuncio 15s)
              </button>`
            : ''
        }

        <div id="bk-phish-result" class="hidden"></div>
      </div>
    `;

    const input = body.querySelector('#bk-phish-input');
    const runBtn = body.querySelector('#bk-phish-run');
    const resultBox = body.querySelector('#bk-phish-result');

    body.querySelector('#bk-phish-demo')?.addEventListener('click', () => {
      soundEngine.play('click');
      input.value = SAMPLE_SCAM;
    });

    body.querySelector('#bk-phish-ad')?.addEventListener('click', async (e) => {
      soundEngine.play('click');
      e.currentTarget.disabled = true;
      try {
        await ctx.watchRewardedAd('escudo');
        render();
      } catch (err) {
        e.currentTarget.disabled = false;
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });

    async function runScan() {
      const text = input.value.trim();
      if (text.length < 6) {
        ctx.showToast('Pegá un link o mensaje para analizar', '🔍');
        return;
      }
      soundEngine.play('click');
      triggerHaptic('medium');
      runBtn.disabled = true;
      runBtn.textContent = 'Analizando...';

      try {
        const res = await api.analyzeEscudo(text);
        if (res.profile) {
          ctx.updateProfile(res.profile);
          const qp = body.querySelector('#bk-phish-quota');
          if (qp) qp.textContent = res.profile.isPro ? '∞ PRO' : `${res.profile.escudoScansRemaining}/${res.profile.escudoScansLimit} hoy`;
        }
        const r = res.result;
        const theme =
          r.verdict === 'danger'
            ? { cls: 'bg-rose-500/15 border-rose-400/50', badge: 'bg-rose-500 text-white', light: '🔴', label: 'PELIGRO · POSIBLE ESTAFA' }
            : r.verdict === 'warning'
              ? { cls: 'bg-amber-500/15 border-amber-400/50', badge: 'bg-amber-400 text-slate-950', light: '🟡', label: 'DUDOSO · PRECAUCIÓN' }
              : { cls: 'bg-emerald-500/15 border-emerald-400/50', badge: 'bg-emerald-400 text-slate-950', light: '🟢', label: 'BAJO RIESGO' };

        resultBox.classList.remove('hidden');
        resultBox.innerHTML = `
          <div class="rounded-xl border p-3 space-y-2.5 ${theme.cls}">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-xl">${theme.light}</span>
                <div class="min-w-0">
                  <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${theme.badge}">${theme.label}</span>
                  <p class="font-display text-xs font-extrabold text-white mt-0.5 leading-tight">${escapeHTML(r.headline)}</p>
                </div>
              </div>
              <span class="font-display text-lg font-black text-white tabular-nums shrink-0">${r.riskScore}%</span>
            </div>
            <p class="text-[11px] text-slate-100 leading-relaxed">${escapeHTML(r.summary)}</p>
            <ul class="space-y-1 bg-tg-bg/70 rounded-lg p-2.5 border border-white/8">
              ${(r.redFlags || [])
                .map((f) => `<li class="text-[11px] text-slate-200 flex items-start gap-1.5"><span>${r.verdict === 'safe' ? '✓' : '⚠️'}</span><span>${escapeHTML(f)}</span></li>`)
                .join('')}
            </ul>
            <p class="text-[11px] font-bold text-sky-200">👉 ${escapeHTML(r.recommendation)}</p>
            <div class="grid grid-cols-2 gap-1.5">
              <button id="bk-phish-share" type="button" class="py-2 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-extrabold text-white">
                📣 Alertar grupo
              </button>
              <button id="bk-phish-report" type="button" class="py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-[11px] font-extrabold text-rose-200">
                🚨 Reportar al Muro
              </button>
            </div>
          </div>
        `;

        resultBox.querySelector('#bk-phish-share')?.addEventListener('click', async () => {
          const shareUrl = buildAppShareUrl({
            startParam: 'bunker_escudo',
            botUsername: ctx.state.config.botUsername,
            appShortName: ctx.state.config.appShortName,
            fallbackQuery: { app: 'bunker', tab: 'escudo' },
          });
          const shareText = `🛡️ ALERTA BÚNKER IA (${theme.light} Riesgo ${r.riskScore}%)\n${r.headline}\n${r.recommendation}\nVerificá enlaces gratis acá:`;
          await copyToClipboard(`${shareText}\n${shareUrl}`);
          shareViaTelegram({ shareUrl, text: shareText });
        });

        resultBox.querySelector('#bk-phish-report')?.addEventListener('click', () => {
          soundEngine.play('click');
          bunkerCtx.switchTab('comunidad', { reportPrefill: text.slice(0, 85) });
        });

        soundEngine.play(r.verdict === 'danger' ? 'wrong' : r.verdict === 'safe' ? 'correct' : 'tick');
      } catch (err) {
        if (err.code === 'ESCUDO_LIMIT_REACHED') {
          ctx.showToast('Sin análisis gratis hoy · Usá el botón de anuncio +2', '🎬');
        } else {
          ctx.showToast(err.message || 'No se pudo analizar', '⚠️');
        }
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = '🛡️ Analizar ahora';
      }
    }

    runBtn?.addEventListener('click', runScan);
    if (prefillPhishing) {
      const toScan = prefillPhishing;
      prefillPhishing = '';
      input.value = toScan;
      runScan();
    }
  }

  // ---- 2. FOTO LIMPIA (BORRADO EXIF / GPS 100% LOCAL EN CANVAS) ----
  function renderExifTool(body) {
    body.innerHTML = `
      <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-emerald-400/25">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-sm font-extrabold text-white">🖼️ Foto Limpia (Sin EXIF / GPS)</h3>
            <p class="text-[11px] text-slate-400">Elimina ubicación GPS, fecha y modelo de celular antes de enviar</p>
          </div>
          <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 shrink-0">
            100% Local
          </span>
        </div>

        <label for="bk-exif-file"
          class="block cursor-pointer rounded-2xl border-2 border-dashed border-teal-400/40 bg-tg-bg/70 hover:bg-tg-card-hover p-5 text-center transition space-y-1.5">
          <span class="text-3xl block">📸</span>
          <p class="text-xs font-extrabold text-white">Tocá para elegir una foto de tu galería</p>
          <p class="text-[10px] text-slate-400">Tu imagen nunca sale de tu dispositivo ($0 subida)</p>
          <input id="bk-exif-file" type="file" accept="image/*" class="hidden" />
        </label>

        <div id="bk-exif-output" class="hidden space-y-2.5"></div>
      </div>
    `;

    const fileInput = body.querySelector('#bk-exif-file');
    const outBox = body.querySelector('#bk-exif-output');

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      soundEngine.play('click');
      triggerHaptic('medium');

      try {
        const buf = await file.arrayBuffer();
        const meta = inspectImageMetadata(buf);
        const origUrl = URL.createObjectURL(file);

        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = () => reject(new Error('No se pudo leer la imagen.'));
          img.src = origUrl;
        });

        const maxEdge = 2048;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (Math.max(w, h) > maxEdge) {
          const ratio = maxEdge / Math.max(w, h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const c2d = canvas.getContext('2d');
        c2d.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(origUrl);

        const cleanBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
        if (!cleanBlob) throw new Error('Error generando imagen limpia.');

        revokeCleanPhoto();
        cleanPhotoUrl = URL.createObjectURL(cleanBlob);
        const cleanName = `foto-limpia-${Date.now().toString().slice(-5)}.jpg`;
        const kbOrig = Math.max(1, Math.round(file.size / 1024));
        const kbClean = Math.max(1, Math.round(cleanBlob.size / 1024));

        outBox.classList.remove('hidden');
        outBox.innerHTML = `
          <div class="rounded-xl bg-emerald-500/12 border border-emerald-400/40 p-3 space-y-2.5">
            <div class="flex items-center gap-3">
              <img src="${cleanPhotoUrl}" alt="Vista limpia" class="w-16 h-16 rounded-xl object-cover border border-white/15 shrink-0" />
              <div class="min-w-0 space-y-0.5">
                <span class="inline-block text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950">
                  ✓ 100% METADATOS BORRADOS
                </span>
                <p class="text-xs font-extrabold text-white truncate">${escapeHTML(cleanName)}</p>
                <p class="text-[10px] text-slate-300">
                  ${meta.hasExif ? (meta.hasGpsHint ? '⚠️ Tenía EXIF/dispositivo -> Eliminado' : '⚠️ Bloque EXIF -> Eliminado') : '✓ Re-codificada limpia'} · ${w}×${h}px
                </p>
                <p class="text-[10px] text-emerald-300 font-bold">Original ${kbOrig} KB → Limpia ${kbClean} KB</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <a id="bk-exif-download" href="${cleanPhotoUrl}" download="${cleanName}"
                class="btn-hero-emerald py-2.5 px-3 rounded-xl text-center text-xs font-extrabold text-white transition active:scale-95">
                ⬇️ Descargar limpia
              </a>
              <button id="bk-exif-share" type="button"
                class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-xs font-bold text-white transition active:scale-95">
                📤 Compartir
              </button>
            </div>
          </div>
        `;

        outBox.querySelector('#bk-exif-share')?.addEventListener('click', async () => {
          const shareFile = new File([cleanBlob], cleanName, { type: 'image/jpeg' });
          if (navigator.canShare && navigator.canShare({ files: [shareFile] })) {
            try {
              await navigator.share({ files: [shareFile], title: 'Foto Limpia · Búnker IA' });
              return;
            } catch {}
          }
          outBox.querySelector('#bk-exif-download')?.click();
          ctx.showToast('Descargando foto limpia...', '⬇️');
        });

        soundEngine.play('correct');
        triggerHaptic('success');
      } catch (err) {
        ctx.showToast(err.message || 'No se pudo procesar la foto', '⚠️');
      }
    });
  }

  // ---- 3. BÓVEDA CIFRADA AES-256-GCM (100% LOCAL) ----
  function renderVaultTool(body) {
    let vaultMode = 'encrypt';

    function drawVault() {
      const cryptoOk = Boolean(window.crypto?.subtle);
      body.innerHTML = `
        <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-cyan-400/25">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-display text-sm font-extrabold text-white">🔐 Bóveda AES-256</h3>
              <p class="text-[11px] text-slate-400">Cifrá claves Wi-Fi o datos bancarios antes de mandarlos por chat</p>
            </div>
            <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/35 shrink-0">
              AES-256-GCM
            </span>
          </div>

          <div class="grid grid-cols-2 gap-1.5 bg-tg-bg/75 p-1 rounded-xl border border-white/8">
            <button type="button" data-vmode="encrypt"
              class="py-1.5 rounded-lg text-xs font-extrabold transition ${vaultMode === 'encrypt' ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40' : 'text-slate-400'}">
              🔒 Cifrar
            </button>
            <button type="button" data-vmode="decrypt"
              class="py-1.5 rounded-lg text-xs font-extrabold transition ${vaultMode === 'decrypt' ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40' : 'text-slate-400'}">
              🔓 Descifrar
            </button>
          </div>

          ${
            !cryptoOk
              ? '<p class="text-xs text-amber-300">Web Crypto requiere HTTPS o localhost.</p>'
              : `
            <textarea id="bk-vault-text" rows="3" maxlength="2000"
              placeholder="${vaultMode === 'encrypt' ? 'Ej: Wi-Fi Casa: F3nix_5G / Clave: MiClaveSegura99' : 'Pegá acá el bloque que empieza con F3NIX-AES256:...'}"
              class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-cyan-400 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 outline-none resize-none font-mono"></textarea>

            <div class="flex items-center gap-2">
              <input id="bk-vault-pass" type="password" maxlength="80" placeholder="Palabra clave secreta (compartila en persona)"
                class="flex-1 bg-tg-bg/85 border border-slate-700/70 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none" />
              <button id="bk-vault-eye" type="button" class="px-3 py-2 rounded-xl glass-subtle text-xs text-slate-300">👁️</button>
            </div>

            <button id="bk-vault-go" type="button"
              class="btn-hero-bunker w-full py-2.5 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              ${vaultMode === 'encrypt' ? '🔒 Generar mensaje cifrado' : '🔓 Descifrar mensaje'}
            </button>

            <div id="bk-vault-out" class="hidden rounded-xl bg-tg-bg/85 border border-teal-400/35 p-3 space-y-2">
              <p class="text-[10px] font-extrabold uppercase text-teal-300" id="bk-vault-out-label"></p>
              <p id="bk-vault-out-text" class="text-[11px] font-mono text-white break-all select-all leading-relaxed"></p>
              <div class="grid grid-cols-2 gap-1.5">
                <button id="bk-vault-copy" type="button" class="py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white">
                  📋 Copiar
                </button>
                <button id="bk-vault-tg" type="button" class="py-2 rounded-lg bg-tg-primary/25 hover:bg-tg-primary/35 border border-tg-primary/40 text-xs font-extrabold text-sky-200">
                  📤 Enviar por chat
                </button>
              </div>
            </div>
          `
          }
        </div>
      `;

      body.querySelectorAll('[data-vmode]').forEach((b) => {
        b.addEventListener('click', () => {
          soundEngine.play('click');
          vaultMode = b.dataset.vmode;
          drawVault();
        });
      });

      const passInput = body.querySelector('#bk-vault-pass');
      body.querySelector('#bk-vault-eye')?.addEventListener('click', () => {
        if (!passInput) return;
        passInput.type = passInput.type === 'password' ? 'text' : 'password';
      });

      body.querySelector('#bk-vault-go')?.addEventListener('click', async () => {
        const text = body.querySelector('#bk-vault-text')?.value.trim() || '';
        const pass = passInput?.value || '';
        if (!text || pass.length < 3) {
          ctx.showToast('Completá el texto y una palabra clave (mín. 3 letras)', '🔐');
          return;
        }
        soundEngine.play('click');
        try {
          const result = vaultMode === 'encrypt' ? await encryptAes256(text, pass) : await decryptAes256(text, pass);
          const out = body.querySelector('#bk-vault-out');
          out.classList.remove('hidden');
          body.querySelector('#bk-vault-out-label').textContent =
            vaultMode === 'encrypt' ? '✓ Cifrado con AES-256 (tu clave NO se incluye acá):' : '✓ Contenido descifrado:';
          body.querySelector('#bk-vault-out-text').textContent = result;

          body.querySelector('#bk-vault-copy').onclick = async () => {
            await copyToClipboard(result);
            ctx.showToast('Copiado al portapapeles', '📋');
          };
          body.querySelector('#bk-vault-tg').onclick = () => {
            const shareUrl = buildAppShareUrl({
              startParam: 'bunker_escudo',
              botUsername: ctx.state.config.botUsername,
              appShortName: ctx.state.config.appShortName,
              fallbackQuery: { app: 'bunker', tab: 'escudo' },
            });
            shareViaTelegram({
              shareUrl,
              text: `🔐 Te mando un dato cifrado con Búnker IA. Abrilo en Escudo → AES con nuestra clave:\n\n${result}`,
            });
          };

          soundEngine.play('correct');
          triggerHaptic('success');
        } catch {
          soundEngine.play('wrong');
          triggerHaptic('error');
          ctx.showToast('Clave incorrecta o bloque cifrado dañado', '🔐');
        }
      });
    }

    drawVault();
  }

  // ---- 4. VISOR DE QR SEGURO (CÁMARA O CAPTURA -> INSPECCIÓN PREVIA) ----
  function renderQrTool(body) {
    const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;

    body.innerHTML = `
      <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-teal-400/25">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-sm font-extrabold text-white">📷 Visor de QR Seguro</h3>
            <p class="text-[11px] text-slate-400">Revela el enlace oculto ANTES de abrirlo</p>
          </div>
          <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/35 shrink-0">
            Sin abrir
          </span>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <label for="bk-qr-file"
            class="cursor-pointer py-3 px-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/40 text-center text-xs font-extrabold text-teal-100 transition active:scale-95">
            🖼️ Subir captura QR
            <input id="bk-qr-file" type="file" accept="image/*" class="hidden" />
          </label>
          <button id="bk-qr-cam-btn" type="button"
            class="py-3 px-2 rounded-xl glass-subtle hover:bg-tg-card-hover border border-white/10 text-xs font-extrabold text-white transition active:scale-95">
            📹 Usar cámara
          </button>
        </div>

        <div id="bk-qr-cam-wrap" class="hidden relative rounded-xl overflow-hidden border border-teal-400/40 bg-black">
          <video id="bk-qr-video" autoplay playsinline muted class="w-full h-52 object-cover"></video>
          <div class="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div class="w-36 h-36 rounded-2xl border-2 border-teal-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"></div>
          </div>
          <button id="bk-qr-cam-stop" type="button"
            class="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-bold">
            ✕ Cerrar
          </button>
        </div>

        ${
          !hasBarcodeDetector
            ? `<p class="text-[10px] text-amber-200/90 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2.5 leading-snug">
                ℹ️ Este navegador no incluye lector QR nativo (<code>BarcodeDetector</code>). En Chrome/Android funciona directo; acá también podés pegar cualquier enlace leído de un QR abajo para inspeccionarlo.
              </p>`
            : ''
        }

        <div class="flex items-center gap-1.5">
          <input id="bk-qr-manual" type="text" placeholder="O pegá el enlace leído de un QR..."
            class="flex-1 bg-tg-bg/85 border border-slate-700/70 focus:border-teal-400 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none" />
          <button id="bk-qr-inspect-btn" type="button" class="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white shrink-0">
            Ver
          </button>
        </div>

        <div id="bk-qr-result" class="hidden"></div>
      </div>
    `;

    function showDecodedQr(rawValue) {
      stopCamera();
      body.querySelector('#bk-qr-cam-wrap')?.classList.add('hidden');
      const val = String(rawValue || '').trim();
      if (!val) return;

      const isUrl = /^https?:\/\//i.test(val) || /^[a-z0-9.-]+\.[a-z]{2,}/i.test(val);
      let host = '';
      try {
        host = new URL(/^https?:\/\//i.test(val) ? val : `https://${val}`).hostname;
      } catch {}
      const suspiciousTld = /\.(xyz|top|tk|ml|click|buzz|vip|loan)$/i.test(host);
      const isShortener = /(bit\.ly|tinyurl|t\.co|cutt\.ly|rb\.gy|shorturl)/i.test(host);

      const resBox = body.querySelector('#bk-qr-result');
      resBox.classList.remove('hidden');
      resBox.innerHTML = `
        <div class="rounded-xl border ${suspiciousTld || isShortener ? 'border-amber-400/50 bg-amber-500/12' : 'border-teal-400/40 bg-teal-500/10'} p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${suspiciousTld || isShortener ? 'bg-amber-400 text-slate-950' : 'bg-teal-400 text-slate-950'}">
              ${isUrl ? (suspiciousTld ? '⚠️ DOMINIO SOSPECHOSO' : isShortener ? '🟡 ENLACE ACORTADO' : '🔗 ENLACE DETECTADO') : '📝 TEXTO PLANO'}
            </span>
            ${host ? `<span class="text-[10px] font-mono text-slate-300 truncate">${escapeHTML(host)}</span>` : ''}
          </div>
          <p class="text-xs font-mono text-white break-all bg-tg-bg/80 p-2.5 rounded-lg border border-white/10">
            ${escapeHTML(val)}
          </p>
          <div class="grid grid-cols-2 gap-1.5">
            <button id="bk-qr-scan-ai" type="button"
              class="btn-hero-shield py-2 px-2 rounded-lg text-[11px] font-extrabold text-white">
              🛡️ Analizar con IA
            </button>
            <button id="bk-qr-copy" type="button"
              class="py-2 px-2 rounded-lg glass-subtle text-[11px] font-bold text-slate-200">
              📋 Copiar destino
            </button>
          </div>
        </div>
      `;

      resBox.querySelector('#bk-qr-scan-ai')?.addEventListener('click', () => {
        soundEngine.play('click');
        prefillPhishing = val;
        activeTool = 'phishing';
        render();
      });
      resBox.querySelector('#bk-qr-copy')?.addEventListener('click', async () => {
        await copyToClipboard(val);
        ctx.showToast('Contenido del QR copiado', '📋');
      });

      soundEngine.play('correct');
      triggerHaptic('success');
    }

    body.querySelector('#bk-qr-inspect-btn')?.addEventListener('click', () => {
      const val = body.querySelector('#bk-qr-manual')?.value.trim();
      if (!val) return;
      showDecodedQr(val);
    });

    body.querySelector('#bk-qr-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!hasBarcodeDetector) {
        ctx.showToast('Tu navegador no soporta BarcodeDetector para imágenes', '⚠️');
        return;
      }
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const bmp = await createImageBitmap(file);
        const codes = await detector.detect(bmp);
        bmp.close?.();
        if (!codes.length) {
          ctx.showToast('No se detectó ningún código QR en esa imagen', '📷');
          return;
        }
        showDecodedQr(codes[0].rawValue);
      } catch {
        ctx.showToast('No se pudo leer el QR de esa captura', '⚠️');
      }
    });

    body.querySelector('#bk-qr-cam-btn')?.addEventListener('click', async () => {
      if (!hasBarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
        ctx.showToast('Cámara QR nativa disponible en Chrome/Telegram móvil', '📷');
        return;
      }
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        const wrap = body.querySelector('#bk-qr-cam-wrap');
        const video = body.querySelector('#bk-qr-video');
        wrap.classList.remove('hidden');
        video.srcObject = cameraStream;
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        qrScanInterval = setInterval(async () => {
          if (video.readyState < 2) return;
          try {
            const codes = await detector.detect(video);
            if (codes.length > 0 && codes[0].rawValue) {
              showDecodedQr(codes[0].rawValue);
            }
          } catch {}
        }, 450);
      } catch {
        ctx.showToast('Permiso de cámara denegado o no disponible', '📷');
      }
    });

    body.querySelector('#bk-qr-cam-stop')?.addEventListener('click', () => {
      stopCamera();
      body.querySelector('#bk-qr-cam-wrap')?.classList.add('hidden');
    });
  }

  render();

  return () => {
    stopCamera();
    revokeCleanPhoto();
  };
}
