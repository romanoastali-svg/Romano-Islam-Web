(() => {
  'use strict';
  const element = document.currentScript;
  const root = new URL('../', element.src);
  const slots = /@@RI:([a-z0-9-]+\/[a-z0-9-]+):([tjqm]):([a-z0-9-]+)@@/g;
  const htmlEscapes = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
  const escapeText = value => value.replace(/[&<>"']/g, character => htmlEscapes[character]);
  const escapeJSON = value => JSON.stringify(value).replace(/[<\u2028\u2029]/g, character =>
    '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));

  function template(doc) {
    const node = doc.getElementById('ri-page-template');
    return node ? JSON.parse(node.textContent) : null;
  }

  const menuPath = 'zajednicko/navigacija.json';
  const menuContainers = /(<div class="(?:design-menu ri-menu-items|portal-drawer-links)">)[\s\S]*?(<\/div>)/g;
  const menuHref = /^(?:#[a-z0-9-]+|(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.html(?:#[a-z0-9-]+)?)$/;

  async function renderMenu(html, snapshot) {
    if (!html.includes('ri-menu-items') && !html.includes('portal-drawer-links')) return html;
    const entry = snapshot.data.books.find(book => book.path === menuPath && book.kind === 'page-content');
    if (!entry) return html;

    try {
      const {datasets: {stavke}} = await RomanoData.book(entry, snapshot.source);
      if (!Array.isArray(stavke) || !stavke.length || !stavke.every(item =>
        item && typeof item.label === 'string' && item.label.trim() &&
        typeof item.icon === 'string' &&
        typeof item.appHref === 'string' && menuHref.test(item.appHref) &&
        typeof item.webHref === 'string' && menuHref.test(item.webHref) && !item.webHref.startsWith('#'))) {
        throw new Error('Neispravna centralna navigacija.');
      }

      return html.replace(menuContainers, (_, open, close) => {
        const portal = open.includes('portal-drawer-links');
        const menuItems = portal ? stavke.filter(item => item.webHref !== 'prijava.html') : stavke;
        const links = menuItems.map(({label, icon, appHref, webHref}) => {
          const href = portal ? webHref : appHref;
          const hrefValue = href.startsWith('#') ? href : new URL(href, root).href;
          const route = !portal && href.startsWith('#') ? href.slice(1) : '';
          const routeAttr = route ? ' data-ri-menu-route="' + escapeText(route) + '"' : '';
          const flightId = route === 'ri-flight' ? ' id="ri-flight-menu-link"' : '';
          const linkClass = portal ? 'portal-drawer-link' : 'ri-menu-link';
          const iconClass = portal ? 'menu-ico' : 'ri-menu-icon';
          const arrow = portal ? '<span class="menu-next" aria-hidden="true">›</span>' : '<b aria-hidden="true">›</b>';
          return '<a class="' + linkClass + '" href="' + escapeText(hrefValue) + '"' + routeAttr + flightId +
            '><span class="' + iconClass + '" aria-hidden="true">' + escapeText(icon) +
            '</span><span>' + escapeText(label) + '</span>' + arrow + '</a>';
        });
        return open + links.join('') + close;
      });
    } catch (error) {
      console.warn('Centralna navigacija nije dostupna.', error);
      return html;
    }
  }

function riMountMenuAccount(accountUrl) {
  const menuSelector = '.design-menu.ri-menu-items, .portal-drawer-links';
  const entries = [];
  const expected = new URL(accountUrl);
  for (const menu of document.querySelectorAll(menuSelector)) {
    const portal = menu.classList.contains('portal-drawer-links');
    let link = [...menu.querySelectorAll('a[href]')].find(anchor => {
      const href = new URL(anchor.href);
      return href.origin === expected.origin && href.pathname === expected.pathname;
    });

    if (!link) {
      link = document.createElement('a');
      link.className = portal ? 'portal-drawer-link' : 'ri-menu-link';
      link.href = accountUrl;
      menu.append(link);
    }
    const label = document.createElement('span');
    label.textContent = 'Priavin tu / Prijavi se';
    link.replaceChildren(label);

    const card = document.createElement('section');
    card.setAttribute('aria-label', 'Moj račun');
    card.style.cssText = 'padding:10px 12px;color:inherit;overflow-wrap:anywhere';
    const summary = document.createElement('strong');
    summary.textContent = 'Prijavljen/a si';
    const identity = document.createElement('div');
    identity.style.margin = '3px 0 7px';
    const logOut = document.createElement('button');
    logOut.type = 'button';
    logOut.textContent = 'Izloguj se';
    logOut.style.cssText = 'font:inherit;padding:6px 10px;min-height:40px;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;cursor:pointer';
    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    card.append(summary, identity, logOut, status);
    entries.push({ link, card, identity, logOut, status });
  }
  if (!entries.length) return;

  function render(user) {
    for (const { link, card, identity, status } of entries) {
      status.textContent = '';
      if (user?.email) {
        const name = user.user_metadata?.full_name || user.user_metadata?.name;
        const address = document.createElement('div');
        address.textContent = user.email;
        identity.replaceChildren();
        if (typeof name === 'string' && name.trim() && name.trim() !== user.email) {
          const nameLabel = document.createElement('div');
          nameLabel.textContent = name.trim();
          identity.append(nameLabel);
        }
        identity.append(address);
        if (link.isConnected) link.replaceWith(card);
      } else if (card.isConnected) {
        identity.replaceChildren();
        card.replaceWith(link);
      }
    }
  }

  async function start() {
    if (!window.supabase?.createClient) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    const client = window.supabase.createClient(
      'https://tvrssnhqmcthptusyynk.supabase.co',
      'sb_publishable_Z7qgxUiOmOzWMOltfs86EQ_YmHPmGBt',
      { auth: { detectSessionInUrl: false } }
    );

    client.auth.onAuthStateChange((_event, session) => render(session?.user));
    const refresh = async () => {
      const { data, error } = await client.auth.getSession();
      if (!error) render(data.session?.user);
    };
    window.addEventListener('pageshow', event => {
      if (event.persisted) void refresh().catch(() => {});
    });

    for (const { logOut } of entries) {
      logOut.addEventListener('click', async () => {
        for (const entry of entries) entry.logOut.disabled = true;
        try {
          const { error } = await client.auth.signOut({ scope: 'local' });
          if (error) throw error;
          render(null);
        } catch {
          for (const entry of entries) entry.status.textContent = 'Odjava nije uspjela. Pokušaj ponovo.';
        } finally {
          for (const entry of entries) entry.logOut.disabled = false;
        }
      });
    }
    await refresh();
  }

  void start().catch(() => {});
}

  function withMenuAccount(markup) {
    const accountUrl = JSON.stringify(new URL('prijava.html', root).href).replace(/</g, '\\u003c');
    const setup = '<script id="ri-menu-account">(' + riMountMenuAccount.toString() + ')(' + accountUrl + ');<\/script>';
    const closingBody = markup.toLowerCase().lastIndexOf('</body>');
    return closingBody >= 0 ? markup.slice(0, closingBody) + setup + markup.slice(closingBody) : markup + setup;
  }

  async function render(page) {
    const snapshot = await RomanoData.catalog();
    const available = new Map(snapshot.data.books.filter(entry => entry.kind === 'page-content')
      .map(entry => [entry.path.slice(0, -5), entry]));
    const paths = [...new Set([...page.html.matchAll(slots)].map(match => match[1]))];
    const values = new Map(await Promise.all(paths.map(async path => {
      const entry = available.get(path);
      if (!entry) throw new Error('Nedostaje centralni izvor: ' + path);
      return [path, await RomanoData.book(entry, snapshot.source)];
    })));
    const html = page.html.replace(slots, (_, path, type, id) => {
      const map = values.get(path)[type === 't' ? 'texts' : 'datasets'];
      if (!Object.hasOwn(map, id)) throw new Error('Nedostaje sadržaj: ' + id);
      const value = map[id];
      if (type === 't') return escapeText(value);
      return escapeJSON(type === 'q' ? JSON.stringify(value) : type === 'm' ? {...map.osnova, ...value} : value);
    });
    const rendered = await renderMenu(html, snapshot);
    const accountUrl = escapeText(new URL('prijava.html', root).href);
    const accountLink = '<a class="portal-drawer-link" href="' + accountUrl + '">' +
      '<span class="menu-ico" aria-hidden="true">◎</span>' +
      '<span>Priavin tu / Prijavi se</span><span class="menu-next" aria-hidden="true">›</span></a>';
    return withMenuAccount(rendered.replace(menuContainers, (menu, open) =>
      open.includes('portal-drawer-links') ? menu.replace('</a>', '</a>' + accountLink) : menu
    ));
  }

  async function expand(source) {
    const page = template(new DOMParser().parseFromString(source, 'text/html'));
    return page ? render(page) : source;
  }

  async function addBooks(section) {
    if (section === 'historia' || section === 'tabari' || section === 'hadisja') return;
    const snapshot = await RomanoData.catalog();
    const books = snapshot.data.books.filter(entry => entry.kind === 'book' && (entry.section === section || (section === 'angluni' && !RomanoData.portal && entry.section === 'donacia')));
    if (!books.length) return;
    const activePage = [...document.querySelectorAll('.page[id]')].find(node => !node.hidden);
    const area = activePage || document.querySelector('main') || document.body;
    if (!area) return;
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Knjige u rubrici');
    const list = document.createElement('ul');
    for (const book of books) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const readerRoot = RomanoData.portal ? new URL('https://app.romano-islam.de/') : root;
      const target = new URL('taberi/historija.html', readerRoot);
      target.searchParams.set('section', book.section);
      target.searchParams.set('book', book.id);
      target.hash = 'historija';
      link.href = target.href;
      link.textContent = book.title;
      item.append(link);
      list.append(item);
    }
    nav.append(list);
    area.append(nav);
  }

  window.RomanoPage = Object.freeze({expand, addBooks});
  const page = template(document);
  if (!page) return;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(new URL('offline-sw.js', root), {scope: root.pathname}).catch(() => {});
  }

  render(page).then(markup => {
    if (page.extra) {
      const setup = '<script>RomanoPage.addBooks(' + JSON.stringify(page.section) +
        ').catch(() => {});<\/script>';
      const closingBody = markup.toLowerCase().lastIndexOf('</body>');
      if (closingBody >= 0) markup = markup.slice(0, closingBody) + setup + markup.slice(closingBody);
    }
    document.open();
    document.write(markup);
    document.close();
  }).catch(error => {
    console.error(error);
    document.getElementById('ri-page-loading').textContent =
      'Sadržaj nije dostupan. Poveži se s internetom i osvježi stranicu.';
  });
})();
