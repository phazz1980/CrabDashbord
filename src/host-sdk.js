/* CrabLogic Widgets - Host SDK for embedding the constructor into external programs
 * (CrabLogic, Flprog-Web-UI-Generator, Electron, WebView2, plain HTML/React/Vue). Zero dependencies. */
(function (g) {
  'use strict';

  function buildUrl(base, embed, view, opts) {
    opts = opts || {};
    var u = base || 'index.html';
    var sep = u.indexOf('?') >= 0 ? '&' : '?';
    if (embed !== false && u.indexOf('embed=') < 0) { u += sep + 'embed=1'; sep = '&'; }
    if (view && u.indexOf('view=') < 0) { u += sep + 'view=1'; sep = '&'; }
    if (opts.noStorage && u.indexOf('nostorage=') < 0) { u += sep + 'nostorage=1'; sep = '&'; }
    if (opts.adapter && u.indexOf('adapter=') < 0) { u += sep + 'adapter=' + encodeURIComponent(opts.adapter); }
    return u;
  }

  function mount(container, opts) {
    opts = opts || {};
    var origin = opts.origin || '*';
    var ownIframe = !opts.iframe;
    var iframe = opts.iframe || document.createElement('iframe');
    if (ownIframe) {
      iframe.src = buildUrl(opts.url, opts.embed, opts.view, opts);
      iframe.title = opts.title || 'Конструктор панели';
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.style.display = 'block';
      container.appendChild(iframe);
    }

    var state = { manifests: [], pageProps: [], viewModes: [], schema: null, panel: null, view: null, ready: false };
    var queue = [];

    function post(msg) {
      if (!iframe.contentWindow) return;
      if (!state.ready && msg.cl !== 'get') { queue.push(msg); return; }
      iframe.contentWindow.postMessage(msg, origin);
    }

    function onMessage(ev) {
      if (ev.source !== iframe.contentWindow) return;
      if (origin !== '*' && ev.origin !== origin) return;
      var d = ev.data;
      if (!d || !d.cl) return;
      if (d.cl === 'ready') {
        state.ready = true;
        state.manifests = Array.isArray(d.manifests) ? d.manifests : [];
        state.pageProps = Array.isArray(d.pageProps) ? d.pageProps : [];
        state.viewModes = Array.isArray(d.viewModes) ? d.viewModes : [];
        state.schema = d.schema || {
          apiVersion: d.apiVersion || 2,
          formatVersion: d.formatVersion || 1,
          widgets: state.manifests,
          pageProps: state.pageProps,
          viewModes: state.viewModes
        };
        state.panel = d.panel || null;
        state.view = d.view || null;
        if (opts.configure) iframe.contentWindow.postMessage(Object.assign({ cl: 'configure' }, opts.configure), origin);
        if (opts.hostTheme) iframe.contentWindow.postMessage(Object.assign({ cl: 'hostTheme' }, opts.hostTheme), origin);
        while (queue.length) iframe.contentWindow.postMessage(queue.shift(), origin);
        if (opts.onReady) {
          opts.onReady({
            manifests: state.manifests,
            pageProps: state.pageProps,
            viewModes: state.viewModes,
            schema: state.schema,
            panel: state.panel,
            view: state.view,
            apiVersion: d.apiVersion
          });
        }
      } else if (d.cl === 'schema') {
        state.manifests = Array.isArray(d.manifests) ? d.manifests : state.manifests;
        state.pageProps = Array.isArray(d.pageProps) ? d.pageProps : state.pageProps;
        state.viewModes = Array.isArray(d.viewModes) ? d.viewModes : state.viewModes;
        state.schema = d.schema || state.schema;
        if (opts.onSchema) {
          opts.onSchema({
            manifests: state.manifests,
            pageProps: state.pageProps,
            viewModes: state.viewModes,
            schema: state.schema
          });
        }
      } else if (d.cl === 'view') {
        state.view = d.view || state.view;
        if (opts.onView) opts.onView(state.view);
      } else if (d.cl === 'panel') {
        state.panel = d.panel;
        if (opts.onChange) opts.onChange(d.panel);
      } else if (d.cl === 'write') {
        if (opts.onWrite) opts.onWrite({ tag: d.tag, value: d.value, widget: d.widget });
      } else if (d.cl === 'key') {
        if (opts.onKey) opts.onKey({ code: d.code, shift: !!d.shift });
      }
    }
    g.addEventListener('message', onMessage);

    return {
      iframe: iframe,
      getState: function () { return state; },
      getSchema: function () { return state.schema; },
      configure: function (cfg) { post(Object.assign({ cl: 'configure' }, cfg)); },
      setHostTheme: function (theme) { post(Object.assign({ cl: 'hostTheme' }, theme)); },
      setView: function (v) { post(Object.assign({ cl: 'view' }, v)); },
      setPageProps: function (patch) { post({ cl: 'setPageProps', patch: patch }); },
      addWidget: function (type, x, y) { post({ cl: 'add', type: type, x: x, y: y }); },
      dropAt: function (typeOrId, clientX, clientY) {
        var r = iframe.getBoundingClientRect();
        var x = clientX - r.left, y = clientY - r.top;
        if (String(typeOrId).indexOf('unplaced:') === 0) post({ cl: 'drop', id: String(typeOrId).slice(9), x: x, y: y });
        else post({ cl: 'drop', type: String(typeOrId).replace(/^type:/, ''), x: x, y: y });
      },
      updateValues: function (values) { post({ cl: 'values', values: values }); },
      setStatus: function (state, message) { post({ cl: 'status', state: state, message: message || '' }); },
      loadPanel: function (panel, loadOpts) {
        post({
          cl: 'load',
          panel: panel,
          resetHistory: !!(loadOpts && loadOpts.resetHistory),
          silent: !!(loadOpts && loadOpts.silent)
        });
      },
      select: function (id, openProps) { post({ cl: 'select', id: id, openProps: !!openProps }); },
      requestPanel: function () { post({ cl: 'get' }); },
      destroy: function () {
        g.removeEventListener('message', onMessage);
        if (ownIframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }
    };
  }

  var api = { version: 2, mount: mount };
  g.CrabDashHost = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
