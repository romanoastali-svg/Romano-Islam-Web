(() => {
  'use strict';

  const vip = window.RomanoVipLibrary;
  const status = document.getElementById('status');
  const checkout = document.getElementById('checkout');
  const params = new URLSearchParams(location.search);
  const login = 'https://www.romano-islam.de/prijava.html?biblioteka=checkout';

  function showAccess() {
    checkout.hidden = true;
    status.textContent = 'VIP pristup je aktivan. Isti račun koristi za čitanje na webu i u aplikaciji.';
  }

  async function openCheckout() {
    checkout.disabled = true;
    status.textContent = 'Provjeravam račun prije probne uplate…';
    try {
      const client = await vip.client();
      const {data, error} = await client.auth.getSession();
      if (error) throw error;
      if (!data.session || data.session.user.is_anonymous) {
        location.replace(login);
        return;
      }
      if (await vip.rpc('romano_vip_biblioteka')) {
        showAccess();
        return;
      }

      const response = await fetch('https://tvrssnhqmcthptusyynk.supabase.co/functions/v1/romano-stripe-test-checkout', {
        method: 'POST',
        headers: {Authorization: 'Bearer ' + data.session.access_token}
      });
      const result = await response.json();
      if (result.purchased === true && response.ok) {
        showAccess();
        return;
      }
      if (!response.ok || new URL(result.url).origin !== 'https://checkout.stripe.com') {
        throw new Error('Stripe Checkout nije dostupan');
      }
      location.replace(result.url);
    } catch {
      status.textContent = 'Probna uplata trenutno nije dostupna. Pokušaj ponovo.';
      checkout.hidden = false;
      checkout.disabled = false;
    }
  }

  async function confirmPayment() {
    status.textContent = 'Provjeravam potvrdu Stripe Sandbox uplate…';
    try {
      for (let attempt = 0; attempt < 12; attempt++) {
        if (await vip.rpc('romano_vip_biblioteka')) {
          showAccess();
          status.textContent = 'Probna uplata je potvrđena. VIP pristup je aktivan. Isti račun koristi za čitanje na webu i u aplikaciji.';
          return;
        }
        if (attempt < 11) await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch {}
    status.textContent = 'Potvrda uplate još nije dostupna. Osvježi ovu stranicu da ponovo provjeriš.';
  }

  if (!vip.web) return;
  checkout.addEventListener('click', openCheckout);
  if (params.get('stripe_test') === 'success') void confirmPayment();
  else if (params.get('kupovina') === '1') void openCheckout();
  else {
    status.textContent = params.get('stripe_test') === 'cancel'
      ? 'Probna uplata je prekinuta.' : 'Probna kupovina koristi Stripe Sandbox.';
    checkout.hidden = false;
  }
})();
