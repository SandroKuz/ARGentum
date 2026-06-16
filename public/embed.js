/*!
 * ARdesign Embed Widget — кнопка «Примерить в AR» для сайта продавца.
 * https://ardesign.by/embed.js
 *
 * Подключение в ОДНУ строку (вставить в HTML карточки товара):
 *   <script src="https://ardesign.by/embed.js" data-ardesign-product="123"></script>
 *
 * С привязкой к продавцу (продажи засчитываются на ваш аккаунт):
 *   <script src="https://ardesign.by/embed.js"
 *           data-ardesign-product="123" data-ardesign-seller="dveri-brest"></script>
 *
 * Свой текст / стиль:
 *   data-ardesign-label="Примерить дверь у себя"  data-ardesign-theme="coral|light|dark"
 *
 * Декларативный режим (несколько кнопок, один скрипт):
 *   <a data-ardesign-product="123">Примерить в AR</a>   ← скрипт подхватит сам
 *   ...
 *   <script src="https://ardesign.by/embed.js"></script>
 *
 * JS API:  window.ARdesign.open(productId, sellerSlug)  ·  window.ARdesign.refresh()
 *
 * Скрипт ничего не загружает с сервера и не читает данные посетителя —
 * только открывает страницу примерки ardesign.by в новой вкладке.
 */
(function () {
  "use strict";

  var VERSION = "1.0.0";

  // Origin определяем из src самого скрипта — корректно и в проде, и в стейдже.
  function resolveOrigin() {
    try {
      var cur = document.currentScript;
      if (cur && cur.src) return new URL(cur.src).origin;
      var all = document.getElementsByTagName("script");
      for (var i = all.length - 1; i >= 0; i--) {
        if (all[i].src && /\/embed\.js(\?|$)/.test(all[i].src)) {
          return new URL(all[i].src).origin;
        }
      }
    } catch (e) { /* noop */ }
    return "https://ardesign.by";
  }

  var ORIGIN = resolveOrigin();

  // Собираем URL страницы примерки. Открываем ПРЕВЬЮ (не сразу AR): на телефоне
  // покупатель жмёт «Примерить у себя», на компьютере получает QR — так надёжнее.
  function buildUrl(productId, sellerSlug) {
    var id = String(productId).replace(/[^0-9]/g, "");
    var path = sellerSlug
      ? "/s/" + encodeURIComponent(sellerSlug) + "/" + id
      : "/model/" + id;
    return ORIGIN + path + "?utm_source=embed&utm_medium=widget";
  }

  function open(productId, sellerSlug) {
    if (!productId) return;
    var w = window.open(buildUrl(productId, sellerSlug), "_blank", "noopener,noreferrer");
    if (w) w.opener = null;
  }

  // Один раз вставляем стили для дефолтной кнопки.
  function injectStyles() {
    if (document.getElementById("ardesign-embed-style")) return;
    var css =
      ".ardesign-ar-btn{display:inline-flex;align-items:center;gap:9px;" +
      "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;" +
      "font-size:15px;font-weight:700;line-height:1;letter-spacing:-.2px;cursor:pointer;" +
      "padding:13px 22px;border-radius:100px;border:none;text-decoration:none;" +
      "transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .18s,filter .18s;" +
      "-webkit-tap-highlight-color:transparent;}" +
      ".ardesign-ar-btn:hover{transform:translateY(-2px)}" +
      ".ardesign-ar-btn:active{transform:scale(.97)}" +
      ".ardesign-ar-btn svg{flex:0 0 auto}" +
      // coral (default)
      ".ardesign-ar-btn--coral{background:linear-gradient(135deg,#ff6f61 0%,#e8432f 100%);" +
      "color:#fff;box-shadow:0 10px 28px -8px rgba(255,111,97,.6),inset 0 1px 0 rgba(255,255,255,.2)}" +
      ".ardesign-ar-btn--coral:hover{box-shadow:0 16px 36px -8px rgba(255,111,97,.7)}" +
      // light
      ".ardesign-ar-btn--light{background:#fff;color:#16182a;" +
      "box-shadow:0 6px 20px -6px rgba(0,0,0,.25),inset 0 0 0 1px rgba(0,0,0,.08)}" +
      // dark
      ".ardesign-ar-btn--dark{background:#11151f;color:#f5f7fc;" +
      "box-shadow:0 8px 22px -6px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.1)}";
    var s = document.createElement("style");
    s.id = "ardesign-embed-style";
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  // AR-куб иконка.
  var ICON =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
    ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>' +
    '<path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>';

  function makeButton(productId, sellerSlug, label, theme) {
    injectStyles();
    var b = document.createElement("button");
    b.type = "button";
    b.className = "ardesign-ar-btn ardesign-ar-btn--" + (theme || "coral");
    b.innerHTML = ICON + "<span>" + (label || "Примерить в AR") + "</span>";
    b.setAttribute("aria-label", label || "Примерить в AR");
    b.addEventListener("click", function () { open(productId, sellerSlug); });
    return b;
  }

  // Подхватываем элементы [data-ardesign-product] (кроме самого <script>).
  // Если элемент пустой контейнер — вставляем нашу кнопку. Если у него уже
  // есть содержимое (своя вёрстка кнопки) — просто вешаем обработчик клика.
  function enhanceDeclarative() {
    var nodes = document.querySelectorAll("[data-ardesign-product]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.tagName === "SCRIPT") continue;
      if (el.getAttribute("data-ardesign-ready") === "1") continue;
      el.setAttribute("data-ardesign-ready", "1");

      var pid = el.getAttribute("data-ardesign-product");
      var seller = el.getAttribute("data-ardesign-seller") || undefined;
      var label = el.getAttribute("data-ardesign-label") || undefined;
      var theme = el.getAttribute("data-ardesign-theme") || undefined;

      (function (productId, sellerSlug) {
        if (!el.firstChild) {
          el.appendChild(makeButton(productId, sellerSlug, label, theme));
        } else {
          el.style.cursor = "pointer";
          el.addEventListener("click", function (e) {
            e.preventDefault();
            open(productId, sellerSlug);
          });
        }
      })(pid, seller);
    }
  }

  // Инлайн-режим: скрипт с data-ardesign-product вставляет кнопку на своём месте.
  function enhanceInline() {
    var cur = document.currentScript;
    if (!cur || !cur.getAttribute) return;
    var pid = cur.getAttribute("data-ardesign-product");
    if (!pid || cur.getAttribute("data-ardesign-ready") === "1") return;
    cur.setAttribute("data-ardesign-ready", "1");
    var seller = cur.getAttribute("data-ardesign-seller") || undefined;
    var label = cur.getAttribute("data-ardesign-label") || undefined;
    var theme = cur.getAttribute("data-ardesign-theme") || undefined;
    var btn = makeButton(pid, seller, label, theme);
    if (cur.parentNode) cur.parentNode.insertBefore(btn, cur.nextSibling);
  }

  // Публичный API.
  window.ARdesign = {
    version: VERSION,
    origin: ORIGIN,
    open: open,
    refresh: enhanceDeclarative
  };

  enhanceInline();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", enhanceDeclarative);
  } else {
    enhanceDeclarative();
  }
})();
