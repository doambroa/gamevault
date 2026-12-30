// Elige una plataforma en la lista con miniaturas (components/PlataformaSelect.js)
module.exports = async function elegirPlat(modal, nombre) {
  await modal.locator('.ps-btn').first().click();
  await modal.locator('.ps-op').filter({ has: modal.page().locator('.ps-nombre', { hasText: new RegExp('^' + nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) }).first().click();
};
