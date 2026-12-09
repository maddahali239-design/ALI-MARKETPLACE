/* Production API adapter. This file contains no demo users, passwords or catalogue data. */
(function () {
  'use strict';
  const API = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ? `http://${location.hostname}:4000/api`
    : `${location.origin}/api`;
  const TOKEN_KEY = 'velora_session_token';
  const DONE = ['cancelled', 'refunded'];
  const data = {
    v: 3,
    users: [],
    vendors: [],
    products: [],
    bestSellers: [],
    orders: [],
    payouts: [],
    payoutMinimum: 1000,
    hiddenCats: [],
    coupons: [],
    markets: [],
    market: null,
    settings: { name: 'VELORA', email: 'support@velora.store', freeShip: 50, ship: 3, usdToPkrRate: 28000, approval: true, signup: true, homepageConfig: {} }
  };

  function mapProduct(p) {
    const category = p.category || {};
    const parent = category.parent || null;
    const root = parent?.parent || parent || category;
    const categoryPath = [root.slug, parent?.slug, category.slug].filter((slug, index, path) => slug && path.indexOf(slug) === index);
    return {
      id: p.id,
      name: p.name,
      description: p.description || '',
      seoTags: p.seoTags || '',
      cat: root.slug,
      categorySlug: category.slug,
      categoryPath,
      categoryId: category.id,
      categoryName: category.name,
      subcategory: parent ? (parent.parent ? parent.name : category.name) : '',
      subcategorySlug: parent ? parent.slug : '',
      subsubcategory: parent?.parent ? category.name : '',
      variantGroupId: p.variantGroupId || null,
      variantOptions: Array.isArray(p.variantOptions) ? p.variantOptions : [],
      images: Array.isArray(p.variantGroup?.images) ? p.variantGroup.images.filter(image => typeof image === 'string') : [],
      variants: (p.variantGroup?.variants || []).map((variant) => mapProduct(variant)),
      createdAt: p.createdAt || null,
      unitsSold: p.unitsSold || 0,
      vendor: p.vendor.id,
      vendorName: p.vendor.businessName,
      vendorCity: p.vendor.city || '',
      vendorHomeCountry: p.vendor.homeCountry?.name || '',
      vendorSlug: p.vendor.slug || '',
      vendorLogoUrl: p.vendor.logoUrl || '',
      vendorThemeColor: p.vendor.themeColor || '#183a36',
      currency: p.vendor.currency || 'USD',
      marketDeliveryFeeCents: p.vendor.markets?.[0]?.deliveryFeeCents ?? null,
      price: p.priceCents / 100,
      was: p.compareAtCents ? p.compareAtCents / 100 : p.priceCents / 100,
      stock: p.stock,
      status: (p.status || 'LIVE').toLowerCase(),
      sku: p.sku,
      imageUrl: p.imageUrl || '',
      a: p.artKey || 'bag',
      col: p.artColor || '#14566A',
      bg: '#F3F0FA',
      r: p.ratingAvg || 0,
      n: p.ratingCount || 0
    };
  }

  function mapMarketProduct(p) {
    const product = mapProduct(p);
    const market = data.market;
    const marketRate = Number(market?.usdExchangeRate);
    const sourceRate = product.currency === 'USD'
      ? 1
      : product.currency === 'PKR'
        ? Number(data.settings.usdToPkrRate) / 100
        : Number(data.markets.find((item) => item.currencyCode === product.currency)?.usdExchangeRate);
    const marketPriceCents = product.currency === market?.currencyCode
      ? p.priceCents
      : Math.round(p.priceCents * marketRate / sourceRate);
    return {
      ...product,
      variants: product.variants.map(mapMarketProduct),
      marketPrice: marketPriceCents / 100,
      marketCurrency: market?.currencyCode || product.currency,
      free: marketPriceCents >= Math.round(data.settings.freeShip * 100 * marketRate)
    };
  }

  async function request(path, options = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    const headers = { 'Accept': 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    const response = await fetch(`${API}${path}`, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body.error || 'The request could not be completed');
      error.status = response.status;
      throw error;
    }
    return body;
  }

  async function refreshCatalog(marketCode) {
    try {
      const [settings, categories, marketResult] = await Promise.all([
        request('/settings'),
        request('/categories'),
        request('/markets')
      ]);
      const requestedMarket = marketCode || localStorage.getItem('alv_marketCode');
      const market = marketResult.items.find((item) => item.code === requestedMarket) || marketResult.items[0];
      if (!market) throw new Error('No shopping markets are available yet');
      const query = `?limit=100&marketCode=${encodeURIComponent(market.code)}`;
      const [products, bestSellers] = await Promise.all([
        request(`/products${query}`),
        request(`/products/best-sellers?marketCode=${encodeURIComponent(market.code)}`)
      ]);
      data.markets = marketResult.items;
      data.market = market;
      data.marketCode = market.code;
      localStorage.setItem('alv_marketCode', market.code);
      data.settings.name = settings.name;
      data.settings.email = settings.supportEmail;
      data.settings.freeShip = settings.freeShippingCents / 100;
      data.settings.ship = settings.shippingFeeCents / 100;
      data.settings.usdToPkrRate = settings.usdToPkrRate || 280;
      data.settings.homepageConfig = settings.homepageConfig || {};
      data.products = (products.items || []).map(mapMarketProduct);
      data.bestSellers = (bestSellers.items || []).map(mapMarketProduct);
      data.categories = categories.items;
      data.vendors = [...new Map((products.items || []).map((p) => [p.vendor.id, {
        id: p.vendor.id,
        name: p.vendor.businessName,
        status: 'active',
        currency: p.vendor.currency || 'USD',
        commission: 10
      }])).values()];
      if (localStorage.getItem(TOKEN_KEY) && ['admin', 'seller'].includes(data.users[0]?.role)) {
        await refreshProducts();
        await refreshManagedOrders();
        if (data.users[0]?.role === 'admin') {
          const vendors = await request('/manage/vendors');
          data.vendors = (vendors.items || []).map((vendor) => ({
            ...vendor,
            name: vendor.businessName,
            status: vendor.status.toLowerCase(),
            currency: vendor.currency || 'USD',
            payoutMethod: vendor.payoutMethod || null,
            payoutAccountName: vendor.payoutAccountName || null,
            payoutAccountNumber: vendor.payoutAccountNumber || null,
            commission: vendor.commissionBps / 100,
            owner: `${vendor.owner.name} · ${vendor.owner.email}`,
            email: vendor.owner.email,
            joined: vendor.createdAt,
            gross: vendor.grossCents / 100,
            comm: vendor.commissionCents / 100,
            net: vendor.netCents / 100,
            paid: vendor.paidCents / 100,
            balance: vendor.balanceCents / 100,
            sales: vendor.grossCents / 100,
            orders: 0,
            units: 0
          }));
        }
        await refreshPayouts();
      }
    } catch (error) {
      console.error('VELORA API request failed:', error.message);
    }
  }

  async function refreshProducts() {
    const managed = await request('/manage/products?limit=100');
    data.products = (managed.items || []).map((p) => mapProduct(p));
    return data.products;
  }

  async function refreshManagedOrders() {
    const result = await request('/manage/orders?limit=100');
    data.orders = (result.items || []).map((order) => ({
      id: order.code,
      orderId: order.orderId,
      userId: '',
      date: order.createdAt,
      cust: order.customerName,
      email: order.customerEmail || '',
      country: order.country,
      status: order.status.toLowerCase(),
      shipment: order.shipment || null,
      shipments: order.shipments || [],
      currency: order.currency,
      pay: order.payment,
      shipTo: order.shipping,
      items: order.items.map((item) => ({ pid: item.productId, name: item.productName, qty: item.quantity, price: item.unitPriceCents / 100, vendor: item.vendorId })),
      sub: order.subtotalCents / 100,
      ship: (order.shippingCents || 0) / 100,
      discount: (order.discountCents || 0) / 100,
      total: order.totalCents / 100,
      coupon: order.couponCode,
      vendors: order.vendors || [...new Set(order.items.map((item) => item.vendorId))]
    }));
    return data.orders;
  }

  async function refreshPayouts() {
    const result = await request('/manage/payouts');
    data.payoutMinimum = result.minPayoutCents ?? 1000;
    data.payouts = (result.payouts || []).map((payout) => ({
      id: payout.id,
      vendor: payout.vendorId,
      amount: payout.amountCents / 100,
      currency: payout.vendor?.currency || data.vendors.find((vendor) => vendor.id === payout.vendorId)?.currency || 'USD',
      date: payout.requestedAt,
      status: payout.status.toLowerCase(),
      payoutMethod: payout.vendor?.payoutMethod || null,
      payoutAccountName: payout.vendor?.payoutAccountName || null,
      payoutAccountNumber: payout.vendor?.payoutAccountNumber || null
    }));
    return data.payouts;
  }

  async function register({ role, name, email, password, business }) {
    const body = { name, email, password };
    if (role === 'seller') body.business = { name: business.name, city: business.city, countryCode: business.countryCode };
    const result = await request('/auth/register', { method: 'POST', body: JSON.stringify(body) });
    localStorage.setItem(TOKEN_KEY, result.token);
    await refreshSession();
    return session();
  }

  async function login(email, password, role) {
    const result = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    if (role === 'seller' && result.user.role !== 'VENDOR') throw new Error('This is not a seller account');
    if (role === 'admin' && result.user.role !== 'ADMIN') throw new Error('This account cannot sign in here');
    if (role === 'customer' && result.user.role !== 'CUSTOMER') throw new Error('This is not a customer account');
    localStorage.setItem(TOKEN_KEY, result.token);
    await refreshSession();
    return session();
  }

  async function refreshSession() {
    try {
      const result = await request('/auth/me');
      data.users = [{
        id: result.user.id,
        role: result.user.role === 'VENDOR' ? 'seller' : result.user.role.toLowerCase(),
        name: result.user.name,
        email: result.user.email,
        vendorId: result.user.vendor?.id,
        businessName: result.user.vendor?.businessName,
        currency: result.user.vendor?.currency || 'USD',
        homeCountryCode: result.user.vendor?.homeCountryCode,
        homeCountryName: result.user.vendor?.homeCountry?.name,
        vendorStatus: result.user.vendor?.status?.toLowerCase()
      }];
      if (result.user.role === 'CUSTOMER') {
        try { await refreshOrders(); } catch (error) { console.error('Could not load customer orders:', error.message); }
      }
    } catch (error) {
      if (error.status === 401) logout();
      else console.error('Could not restore the signed-in session:', error.message);
    }
  }

  async function refreshOrders() {
    const result = await request('/orders/mine');
    data.orders = (result.items || []).map((order) => ({
      id: order.code,
      orderId: order.id,
      userId: data.users[0]?.id,
      date: order.createdAt,
      cust: data.users[0]?.name || '',
      email: data.users[0]?.email || '',
      country: order.shipCountry,
      status: order.status.toLowerCase(),
      shipments: order.shipments || [],
      currency: order.currency,
      pay: 'COD',
      shipTo: { name: order.shipName, street: order.shipStreet, city: order.shipCity, zip: order.shipZip, country: order.shipCountry, phone: order.shipPhone },
      items: order.items.map((item) => ({ pid: item.productId, name: item.productName, qty: item.quantity, price: item.unitPriceCents / 100, vendor: item.vendorId })),
      sub: order.subtotalCents / 100,
      ship: order.shippingCents / 100,
      discount: order.discountCents / 100,
      total: order.totalCents / 100,
      coupon: order.couponCode
    }));
  }

  function logout() { localStorage.removeItem(TOKEN_KEY); data.users = []; }
  function session() {
    const u = data.users[0];
    if (!u) return null;
    return { user: u, vendor: u.role === 'seller' ? { id: u.vendorId, name: u.businessName, status: u.vendorStatus, currency: u.currency, homeCountryCode: u.homeCountryCode, homeCountryName: u.homeCountryName } : null };
  }
  async function bootstrapSession() { if (localStorage.getItem(TOKEN_KEY)) await refreshSession(); await refreshCatalog(); }

  function liveProducts() { return data.products.filter((p) => p.status === 'live' && p.stock > 0); }
  function bestSellingProducts() { return data.bestSellers.filter((p) => p.status === 'live' && p.stock > 0); }
  function save() {}
  function reset() { throw new Error('Sample data is disabled. Create real records in the management panel.'); }
  function discountFor() { throw new Error('Coupon validation is available during secure checkout'); }
  function sellable(p) { return p.status === 'live' && p.stock > 0; }
  function sum(items) { return items.reduce((a, i) => a + i.price * i.qty, 0); }
  function vstats(id) {
    const vendor = data.vendors.find((item) => item.id === id);
    return vendor
      ? { gross: vendor.gross || 0, comm: vendor.comm || 0, net: vendor.net || 0, paid: vendor.paid || 0, balance: vendor.balance || 0, sales: vendor.sales || 0, orders: vendor.orders || 0, units: vendor.units || 0 }
      : { gross: 0, comm: 0, net: 0, paid: 0, balance: 0, sales: 0, orders: 0, units: 0 };
  }
  async function placeOrder({ lines, shipTo, code }) {
    const result = await request('/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: lines.map((l) => ({ productId: l.pid, quantity: l.qty })),
        marketCode: data.market?.code,
        customer: { name: shipTo.name, email: data.users[0]?.email || '' },
        shipping: shipTo,
        payment: 'COD',
        couponCode: code || undefined
      })
    });
    const orders = result.orders || (result.order ? [result.order] : []);
    data.orders.unshift(...orders.map((order) => {
      const orderLines = lines.map((line) => ({ ...line, product: data.products.find((p) => p.id === line.pid) })).filter((line) => line.product?.currency === order.currency);
      const items = orderLines.map((line) => ({ pid: line.pid, name: line.product.name, qty: line.qty, price: line.product.price, vendor: line.product.vendor }));
      return {
        id: order.code,
        orderId: order.id,
        userId: data.users[0]?.id,
        date: new Date().toISOString(),
        cust: shipTo.name,
        email: data.users[0]?.email || '',
        country: shipTo.country,
        status: order.status.toLowerCase(),
        currency: order.currency,
        pay: 'COD',
        shipTo,
        items,
        sub: order.subtotalCents / 100,
        ship: order.shippingCents / 100,
        discount: order.discountCents / 100,
        total: order.totalCents / 100
      };
    }));
    await refreshCatalog();
    return result;
  }
  async function validateCoupon(code, subtotalCents, currency) {
    return request('/coupons/validate', { method: 'POST', body: JSON.stringify({ code, subtotalCents, currency }) });
  }
  async function saveProduct(product, id) {
    const body = {
      name: product.name,
      description: product.description || null,
      seoTags: product.seoTags || null,
      categoryId: product.categoryId || product.cat,
      priceCents: Math.round(product.price * 100),
      compareAtCents: product.was > product.price ? Math.round(product.was * 100) : null,
      stock: product.stock,
      status: product.status.toUpperCase(),
      imageUrl: product.imageUrl || null,
      vendorId: product.vendor
    };
    const result = await request(id ? `/manage/products/${encodeURIComponent(id)}` : '/manage/products', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(body)
    });
    await refreshCatalog();
    return result;
  }
  async function deleteProduct(id) {
    const result = await request(`/manage/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshCatalog();
    return result;
  }
  async function bulkUpdateProducts(body) {
    const result = await request('/manage/products/bulk-update', { method: 'POST', body: JSON.stringify(body) });
    await refreshCatalog();
    return result;
  }
  async function importProducts(rows, defaultCategoryId, sourceCurrency) {
    const result = await request('/manage/products/import', { method: 'POST', body: JSON.stringify({ rows, defaultCategoryId, sourceCurrency }) });
    await refreshCatalog();
    return result;
  }
  async function uploadProductImage(file) {
    const result = await request('/manage/products/upload-image', {
      method: 'POST',
      body: JSON.stringify(file)
    });
    return result.imageUrl;
  }
  async function publicStore(vendorId) {
    const result = await request(`/stores/${encodeURIComponent(vendorId)}?marketCode=${encodeURIComponent(data.market?.code || '')}`);
    return result.item;
  }
  async function publicProduct(productId) {
    const result = await request(`/products/${encodeURIComponent(productId)}?marketCode=${encodeURIComponent(data.market?.code || '')}`);
    return mapMarketProduct(result.item);
  }
  async function publicStoreProducts(vendorId, page = 1, limit = 100) {
    const query = new URLSearchParams({ page: String(page), limit: String(limit), marketCode: data.market?.code || '' });
    const result = await request(`/stores/${encodeURIComponent(vendorId)}/products?${query}`);
    return {
      ...result,
      items: result.items.map(mapMarketProduct)
    };
  }
  async function changeMarket(countryCode) {
    if (!data.markets.some((market) => market.code === countryCode)) throw new Error('Choose a market that is currently available');
    await refreshCatalog(countryCode);
    if (data.market?.code !== countryCode) throw new Error('The market could not be changed. Please try again.');
    return data.market;
  }
  async function saveShipment(orderId, body) {
    return request(`/manage/orders/${encodeURIComponent(orderId)}/shipment`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  }
  async function setOrderStatus(orderId, status) {
    return request(`/manage/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: status.toUpperCase() })
    });
  }
  function canMove(role, from, to) {
    if (from === to || ['cancelled', 'refunded'].includes(from)) return false;
    if (to === 'refunded' && from !== 'delivered') return false;
    if (role === 'admin') return true;
    const flow = ['pending', 'processing', 'shipped'];
    return role === 'seller' && flow.indexOf(from) !== -1 && flow.indexOf(to) > flow.indexOf(from);
  }

  const DB = { data, save, reset, vstats, sum, DONE, session, register, login, logout, discountFor, validateCoupon, sellable, liveProducts, bestSellingProducts, placeOrder, saveProduct, deleteProduct, bulkUpdateProducts, importProducts, uploadProductImage, publicStore, publicProduct, publicStoreProducts, saveShipment, setOrderStatus, canMove, refreshCatalog, changeMarket, refreshProducts, refreshManagedOrders, refreshPayouts };
  window.DB = DB;
  bootstrapSession()
    .then(() => window.dispatchEvent(new Event('velora:data-ready')))
    .catch((error) => console.error('VELORA startup failed:', error.message));
})();
