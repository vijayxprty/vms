const themeButton = document.getElementById('case-theme');

if (themeButton) {
  const page = document.documentElement;

  function syncCaseTheme() {
    const dark = page.dataset.theme !== 'light';
    themeButton.textContent = dark ? '☀' : '☾';
    themeButton.setAttribute('aria-pressed', String(dark));
    themeButton.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  }

  syncCaseTheme();
  themeButton.addEventListener('click', () => {
    const theme = page.dataset.theme === 'light' ? 'dark' : 'light';
    page.dataset.theme = theme;
    try {
      localStorage.setItem('vk-theme', theme);
    } catch {}
    syncCaseTheme();
  });
}

const dialog=document.getElementById('shot-dialog');if(dialog){const image=document.getElementById('shot-image'),caption=document.getElementById('shot-caption');let opener;function closeShot(){dialog.close();image.removeAttribute('src');if(opener)opener.focus()}document.querySelectorAll('[data-lightbox]').forEach(button=>button.addEventListener('click',()=>{opener=button;image.src=button.dataset.lightbox;image.alt=button.dataset.caption||'Project design';caption.textContent=button.dataset.caption||'Project design';image.classList.toggle('phone-image',button.closest('.phone')!==null);dialog.showModal();document.getElementById('shot-close').focus()}));document.getElementById('shot-close').addEventListener('click',closeShot);dialog.addEventListener('click',event=>{if(event.target===dialog)closeShot()});dialog.addEventListener('cancel',event=>{event.preventDefault();closeShot()})}
const filterButtons=document.querySelectorAll('[data-category-filter]');filterButtons.forEach(button=>button.addEventListener('click',()=>{filterButtons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));let visible=0;document.querySelectorAll('.library-card').forEach(card=>{card.hidden=button.dataset.categoryFilter!=='all'&&card.dataset.category!==button.dataset.categoryFilter;if(!card.hidden)visible++});const empty=document.querySelector('.library-empty');if(empty)empty.hidden=visible>0}));

const initialCategory=new URLSearchParams(location.search).get('category');if(initialCategory){const button=[...filterButtons].find(b=>b.dataset.categoryFilter===initialCategory);if(button)button.click()}
