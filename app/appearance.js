/* Private per-account cabinet appearance. Photos never enter an API request. */
(() => {
  'use strict';
  const workspace = document.querySelector('main.workspace');
  if (!workspace) return;
  const layer = document.createElement('div');
  layer.className = 'za-wall';
  layer.hidden = true;
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<div></div>';
  workspace.prepend(layer);

  const themes = {plain:'Стандарт',sunset:'Закат',aurora:'Сияние',iris:'Ирис'};
  const defaults = () => ({theme:'plain', dim:60, blur:0, zoom:100, x:50, y:50, photo:''});
  const account = () => authState.user?.id || null;
  let owner = null, saved = defaults(), draft, editor, revision = 0, pending = false;
  const prefix = 'data:image/jpeg;base64,';
  const validPhoto = value => typeof value === 'string' && value.startsWith(prefix) &&
    value.length <= 8000000 && !/[^A-Za-z0-9+/=]/.test(value.slice(prefix.length));
  function normalize(value) {
    const result = defaults();
    if (!value) return result;
    if (value.theme === 'photo' && validPhoto(value.photo)) {
      result.photo = value.photo;
      result.theme = 'photo';
    } else if (Object.hasOwn(themes,value.theme)) result.theme = value.theme;
    for (const [k,min,max] of [['dim',35,90],['blur',0,24],['zoom',100,180],['x',0,100],['y',0,100]]) {
      if (Number.isInteger(value[k])) result[k] = Math.min(max,Math.max(min,value[k]));
    }
    return result;
  }

  // Resolve only after the transaction commits, including on low storage devices.
  function storage(id, value) {
    return new Promise((resolve,reject) => {
      const open = indexedDB.open('zetslay-appearance-v1',1);
      open.onupgradeneeded = () => open.result.createObjectStore('walls');
      open.onerror = open.onblocked = () => reject(new Error('storage'));
      open.onsuccess = () => {
        const db = open.result;
        try {
          const tx = db.transaction('walls',value ? 'readwrite' : 'readonly');
          const store = tx.objectStore('walls');
          const op = !value ? store.get(id) : value.theme === 'plain' ? store.delete(id) : store.put(value,id);
          tx.oncomplete = () => resolve(op.result);
          tx.onabort = () => reject(tx.error);
        } catch (e) { reject(e); }
        finally { db.close(); }
      };
    });
  }
  function paint(node,settings) {
    const art = node.firstElementChild;
    node.dataset.wall = settings.theme;
    if (settings.theme === 'photo') {
      let img = art.firstElementChild;
      if (!img) {
        img = new Image();
        img.alt = '';
        art.append(img);
      }
      if (img.getAttribute('src') !== settings.photo) img.src = settings.photo;
      const position = settings.x+'% '+settings.y+'%';
      img.style.objectPosition = position;
      img.style.transformOrigin = position;
      img.style.transform = 'scale('+(settings.zoom/100)+')';
    } else if (art.firstChild) art.replaceChildren();
    node.style.setProperty('--za-dim',settings.dim/100);
    node.style.setProperty('--za-blur',settings.blur+'px');
  }
  function apply(settings) {
    paint(layer,settings);
    const plain = settings.theme === 'plain';
    if (layer.hidden !== plain) {
      layer.hidden = plain;
      workspace.toggleAttribute('data-wallpaper',!plain);
      document.dispatchEvent(new Event('zs-wallpaper'));
    }
  }
  function close() {
    revision++;
    const dialog = editor;
    editor = draft = null;
    pending = false;
    dialog?.close();
    dialog?.remove();
    apply(saved);
  }
  let loading = Promise.resolve();
  function sync() {
    const id = account();
    if (id === owner) return;
    owner = id;
    saved = defaults();
    close();
    const ticket = revision;
    loading = id ? storage(id).then(value => {
      if (ticket === revision && id === account()) {
        saved = normalize(value);
        apply(saved);
      }
    }).catch(()=>{}) : Promise.resolve();
  }

  async function encode(file) {
    if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 12*1024*1024)
      throw Error('Выберите JPG, PNG или WebP размером до 12 МБ.');
    const image = new Image();
    const url = URL.createObjectURL(file);
    try {
      image.src = url;
      await image.decode();
      const w = image.naturalWidth, h = image.naturalHeight;
      if (!w || !h || w*h > 50000000) throw Error();
      const scale = Math.min(1,2560/Math.max(w,h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(w*scale));
      canvas.height = Math.max(1,Math.round(h*scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#14151a';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const result = canvas.toDataURL('image/jpeg',.87);
      if (!validPhoto(result)) throw Error();
      return result;
    } catch { throw Error('Не удалось открыть изображение. Попробуйте другое фото меньшего размера.'); }
    finally { URL.revokeObjectURL(url); }
  }
  function slider(key,name,min,max,unit) {
    return `<label class="za-slider"><span>${name}</span><input type="range" name="${key}" min="${min}" max="${max}"><output data-unit="${unit}"></output></label>`;
  }
  async function show() {
    sync();
    const id = owner;
    await loading;
    if (!id || id !== account() || editor) return;
    const dialog = document.createElement('dialog');
    editor = dialog;
    draft = {...saved};
    const ticket = ++revision;
    const current = () => editor === dialog && ticket === revision && account() === id;
    dialog.className = 'za-editor';
    dialog.setAttribute('aria-labelledby','za-title');
    dialog.innerHTML = `
      <header><h2 id="za-title">Оформление кабинета</h2><button type="button" data-cancel aria-label="Закрыть">×</button></header>
      <div class="za-body">
        <div class="za-preview" aria-hidden="true"><div></div><b>ZetSlay</b></div>
        <div class="za-themes" role="group" aria-label="Фон">
          ${Object.entries(themes).map(([key,title])=>`<button type="button" data-theme-key="${key}"><i data-wall="${key}"></i>${title}</button>`).join('')}
        </div>
        <input hidden type="file" accept="image/jpeg,image/png,image/webp">
        <button type="button" class="za-upload"><span aria-hidden="true">＋</span> Загрузить своё фото</button>
        <p>JPG, PNG или WebP до 12 МБ. Фон сохраняется только в этом браузере для вашего аккаунта.</p>
        <section>
          ${slider('dim','Затемнение',35,90,'%')}
          ${slider('blur','Размытие',0,24,' пкс')}
          ${slider('zoom','Масштаб',100,180,'%')}
          ${slider('x','По горизонтали',0,100,'%')}
          ${slider('y','По вертикали',0,100,'%')}
        </section>
        <p role="alert"></p>
      </div>
      <footer><button type="button" data-reset>Сбросить</button><button type="button" data-cancel>Отмена</button><button type="button" data-save>Сохранить</button></footer>`;
    const get = selector => dialog.querySelector(selector);
    const upload = get('[type=file]'), error = get('[role=alert]');
    const save = get('[data-save]');
    function render() {
      apply(draft);
      paint(get('.za-preview'),draft);
      for (const button of dialog.querySelectorAll('[data-theme-key]'))
        button.setAttribute('aria-pressed',String(button.dataset.themeKey === draft.theme));
      get('section').hidden = draft.theme === 'plain';
      for (const input of dialog.querySelectorAll('[type=range]')) {
        const key = input.name;
        input.parentElement.hidden = ['x','y','zoom'].includes(key) && draft.theme!=='photo';
        input.value = draft[key];
        const output = input.nextElementSibling;
        output.value = input.value + output.dataset.unit;
      }
    }
    function lock(value) {
      pending = value;
      for (const field of dialog.querySelectorAll('button:not([data-cancel]),input')) field.disabled = value;
    }
    dialog.oncancel = e => { e.preventDefault(); if (!saveBusy) close(); };
    let saveBusy = false;
    dialog.onclick = e => {
      const button = e.target.closest('button');
      if (!button || saveBusy) return;
      if (button.hasAttribute('data-cancel')) return close();
      if (pending) return;
      error.textContent = '';
      if (button.matches('.za-upload')) return upload.click();
      if (button.hasAttribute('data-reset')) draft = defaults();
      else if (button.dataset.themeKey) draft.theme = button.dataset.themeKey;
      else return;
      render();
    };
    dialog.oninput = e => {
      if (e.target.type !== 'range') return;
      draft[e.target.name] = e.target.valueAsNumber;
      render();
    };
    upload.onchange = async () => {
      const file = upload.files[0];
      if (!file || !current()) return;
      upload.value = '';
      lock(true);
      try {
        const photo = await encode(file);
        if (!current()) return;
        draft = {...defaults(),theme:'photo',photo};
        render();
      } catch(e) { if (current()) error.textContent = e.message; }
      finally { if (current()) lock(false); }
    };
    save.onclick = async () => {
      if (!current() || pending) return;
      saveBusy = true;
      lock(true);
      const value = normalize(draft);
      try {
        await storage(id,value);
        if (!current()) return;
        saved = value;
        close();
        if (typeof showToast==='function') showToast('Оформление сохранено','success');
      } catch {
        if (!current()) return;
        error.textContent='Не удалось сохранить фон. Проверьте свободное место и разрешение на хранение данных сайта.';
        saveBusy = false;
        lock(false);
      }
    };
    document.body.append(dialog);
    render();
    dialog.showModal();
  }
  document.addEventListener('click',e=>{
    if (!e.target.closest('[data-appearance-open]')) return;
    const menu = document.querySelector('.zs-account-menu');
    if (menu?.hidePopover && menu.matches(':popover-open')) menu.hidePopover();
    if (workspace.inert) setSidebar(false);
    void show();
  });
  window.ZetSlayAppearance = {sync};
  document.addEventListener('zs-profile-refresh',sync);
  sync();
})();
