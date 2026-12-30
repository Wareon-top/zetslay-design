// Shared by Confirm Reminder and Review Reminder. No writes on navigation.
function reminderHistoryControls(report) {
  const h=report.history;
  if (!h || report.busy) return '';
  const link=(text,page,attention,selected=false)=>
    `<button type="button" class="button button--ghost" data-history-page="${Number(page)}" data-history-filter="${attention?'uncertain':'all'}" ${selected?'aria-pressed="true" disabled':''}>${text}</button>`;
  return `<div class="reminder-journal-heading" role="group" aria-label="Фильтр напоминаний">
    ${link('Все · '+Number(h.total),1,false,!h.attention)}
    ${link('Нужна проверка · '+Number(h.uncertain),1,true,h.attention)}
    </div>
    ${h.pages>1?`<div class="reminder-journal-heading">
      ${h.page>1?link('‹ Назад',h.page-1,h.attention):''}
      <span>Страница ${Number(h.page)} из ${Number(h.pages)}</span>
      ${h.page<h.pages?link('Далее ›',h.page+1,h.attention):''}
    </div>`:''}`;
}

function bindReminderHistory(key,load) {
  document.addEventListener('click',event=>{
    const button=event.target.closest?.(`[data-${key}-report] [data-history-page]`);
    if (button && !button.disabled) load(null,Number(button.dataset.historyPage),button.dataset.historyFilter);
  });
}
