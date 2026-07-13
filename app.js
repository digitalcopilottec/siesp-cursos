const loginMenu = document.querySelector('.login-menu');
const loginToggle = document.querySelector('[data-login-toggle]');

if (loginToggle && loginMenu) {
  loginToggle.addEventListener('click', () => {
    loginMenu.classList.toggle('open');
  });

  document.addEventListener('click', (event) => {
    if (!loginMenu.contains(event.target)) loginMenu.classList.remove('open');
  });
}
