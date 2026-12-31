/* Barrio Digital · Doña Estela
   Conserva el menú local completo como respaldo visible.
   Solo sustituye el menú local cuando el catálogo central entregue productos publicados. */
(async function initBarrioDigital(){
  const API_URL = window.BD_CONFIG.supabaseUrl + "/functions/v1/bd-catalogo-publico";
  const CATALOG_SLUG = window.BD_CONFIG.catalogoSlug;

  // Respaldo: menú completo que ya viene incluido en app.js.
  const hasActiveLocalProducts = Array.isArray(data.products) && data.products.some(product => product && product.active !== false);
  const localProducts = hasActiveLocalProducts ? data.products.filter(product => product && product.active !== false).slice() : (Array.isArray(defaults.products) ? defaults.products.map(product => ({...product})) : []);
  const localPromos = Array.isArray(data.flashPromos) ? data.flashPromos.slice() : [];
  window.BD_CATALOGO_ESTADO = "cargando";

  // Pintar inmediatamente el menú local antes de esperar a Supabase.
  // Así una consulta lenta, bloqueada o sin respuesta no deja la pantalla vacía.
  data.products = localProducts;
  data.flashPromos = localPromos;
  if (s.view === "menu") render();

  try {
    const response = await fetch(API_URL + "?slug=" + encodeURIComponent(CATALOG_SLUG), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store"
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.ok !== true) {
      data.products = localProducts;
      data.flashPromos = localPromos;
      window.BD_CATALOGO_ESTADO = "muestra local";
      console.info("Doña Estela: se conserva visible el menú local porque el catálogo central no respondió como publicado.");
      if (s.view === "menu") render();
      return;
    }

    const categories = Array.isArray(result.categorias) ? result.categorias : [];
    const categoryNames = new Map(categories.map(category => [category.id, category.nombre]));
    const products = Array.isArray(result.productos) ? result.productos : [];

    // Una respuesta vacía no debe borrar el menú que permite mostrar el negocio.
    if (!products.length) {
      data.products = localProducts;
      data.flashPromos = localPromos;
      window.BD_CATALOGO_ESTADO = "muestra local";
      console.info("Doña Estela: el catálogo central no contiene productos; se conserva el menú local completo.");
      if (s.view === "menu") render();
      return;
    }

    const localByName = new Map(localProducts.map(product => [String(product.name || "").trim().toLocaleLowerCase("es-MX"), product]));
    data.products = products.map((item, index) => {
      const images = Array.isArray(item.imagenes) ? item.imagenes : [];
      const mainImage = images.find(image => image.es_principal) || images[0] || null;
      const local = localByName.get(String(item.nombre || "").trim().toLocaleLowerCase("es-MX"));
      return {
        id: index + 1,
        remoteId: item.id,
        categoryId: item.categoria_id,
        cat: categoryNames.get(item.categoria_id) || item.categoria_nombre || "Productos",
        name: item.nombre,
        price: item.precio == null || Number(item.precio) <= 0 ? null : Number(item.precio),
        description: item.descripcion || "",
        image: local?.image || "",
        imagen_url: mainImage?.url || "",
        active: true,
        available: item.precio != null && Number(item.precio) > 0,
        published: true
      };
    });

    data.flashPromos = (Array.isArray(result.promociones) ? result.promociones : [])
      .filter(promo => promo.tipo_promocion === "precio_especial" && Array.isArray(promo.productos) && promo.productos.length)
      .map(promo => {
        const linkedProduct = data.products.find(product => product.remoteId === promo.productos[0]);
        if (!linkedProduct || linkedProduct.price == null) return null;
        return {
          id: promo.id,
          productId: linkedProduct.id,
          price: Number(promo.valor),
          start: promo.fecha_inicio,
          end: promo.fecha_fin,
          limit: promo.limite_usos_total == null ? 999999 : Number(promo.limite_usos_total),
          used: Number(promo.usos_realizados || 0),
          enabled: true,
          imagen_url: promo.imagen_url || "",
          name: promo.nombre,
          description: promo.descripcion || ""
        };
      }).filter(Boolean);

    window.BD_CATALOGO_ESTADO = "conectado";
    window.BD_CATALOGO_NOMBRE = result.catalogo?.nombre || result.negocio?.nombre || "Doña Estela";
    window.BD_CATALOGO_MOSTRAR_PRECIOS = result.catalogo?.mostrar_precios === true;

    if (s.view === "menu") render();
  } catch (error) {
    data.products = localProducts;
    data.flashPromos = localPromos;
    window.BD_CATALOGO_ESTADO = "muestra local";
    console.error("Barrio Digital: se conserva el menú local porque no se pudo cargar el catálogo público.", error);
    if (s.view === "menu") render();
  }
})();
