const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const COSTO: Record<string, number> = { plan: 2, dibujo: 5, personaje: 5, texto: 0, imagen: 0, version: 0 };
const VERSION = 6;
const TAMANOS = ["2048x2560", "2048x2048", "1664x2496"];
const foto = (b64: unknown) => {
  const t = typeof b64 === "string" && b64.length < 3_000_000 ? b64 : "";
  return t ? new Blob([Uint8Array.from(atob(t), (c) => c.charCodeAt(0))], { type: "image/jpeg" }) : null;
};

async function rpc(nombre: string, args: unknown) {
  let k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!k) try { k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? ""; } catch (_) { /* sin clave */ }
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/" + nombre, {
    method: "POST",
    headers: { apikey: k, "Content-Type": "application/json", ...(k.startsWith("sb_") ? {} : { Authorization: "Bearer " + k }) },
    body: JSON.stringify(args),
  });
  return { status: r.status, data: r.ok ? await r.json().catch(() => null) : null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const u = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", {
      headers: { Authorization: req.headers.get("authorization") ?? "", apikey: req.headers.get("apikey") ?? "" },
    });
    const user = u.ok ? await u.json() : null;
    const owner = (Deno.env.get("OWNER_EMAIL") ?? "").trim().toLowerCase();
    if (!owner) return out({ error: "falta_owner" }, 500);
    if (!user || user.email?.toLowerCase() !== owner) return out({ error: "no_autorizado" }, 403);
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return out({ error: "falta_clave" }, 500);

    const body = await req.json().catch(() => null);
    const tipo = body?.tipo;
    if (!Object.hasOwn(COSTO, String(tipo))) return out({ error: "tipo_desconocido" }, 400);
    if (tipo === "plan" && !String(body.idea ?? "").trim()) return out({ error: "falta_idea" }, 400);
    if (tipo === "dibujo" && !String(body.escena ?? "").trim()) return out({ error: "falta_escena" }, 400);
    if (tipo === "personaje" && !String(body.personaje ?? "").trim()) return out({ error: "falta_personaje" }, 400);
    if (tipo === "version") return out({ version: VERSION });

    // Cobro antes de gastar en OpenAI; si algo falla se devuelve
    let saldo: number | null = null, cobro = "";
    if (COSTO[tipo] > 0) {
      const id = /^[0-9a-f-]{36}$/i.test(body.op ?? "") ? body.op : crypto.randomUUID();
      const c = await rpc("cobrar", { p_id: id, p_usuario: user.id, p_tipo: /^[0-9a-f-]{36}$/i.test(body.libro ?? "") ? tipo + ":" + body.libro : tipo, p_costo: COSTO[tipo] });
      if (c.status !== 404) {
        if (c.status >= 300 || !c.data) return out({ error: "creditos", detalle: "No pude revisar tus créditos (código " + c.status + ")." }, 500);
        if (!c.data.ok) return out({ error: c.data.motivo, saldo: c.data.saldo }, 409);
        saldo = c.data.saldo; cobro = id;
      }
    }
    let hecho = false;
    try {
      const respuesta = await operar();
      hecho = respuesta.ok;
      if (!hecho || !cobro) return respuesta;
      return out({ ...(await respuesta.json()), saldo });
    } finally {
      if (cobro && !hecho) await rpc("reembolsar", { p_id: cobro });
    }

    async function operar(): Promise<Response> {
    const api = (path: string, body: unknown) => fetch("https://api.openai.com/v1/" + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (tipo === "texto") {
      const r = await api("responses", {
        model: Deno.env.get("MODELO_TEXTO") || "gpt-6-luna",
        input: "Escribe en dos frases el inicio de un cuento infantil original, en español y luego en inglés.",
      });
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      const texto = (d.output ?? []).flatMap((o: any) => o.content ?? []).map((c: any) => c.text ?? "").join("");
      return out({ texto });
    }
    if (tipo === "imagen") {
      const r = await api("images/generations", {
        model: Deno.env.get("MODELO_IMAGEN") || "gpt-image-2.6-flare",
        prompt: "Coloring book page for children: a friendly original little fox in a garden. Thick clean black outlines, pure white background, no gray, no shading, no text.",
        size: "1024x1024",
        quality: "low",
      });
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      return out({ imagen: d.data[0].b64_json });
    }
    if (tipo === "plan") {
      const num = Math.min(40, Math.max(11, Number(body.num) || 12));
      const limpio = (x: unknown) => String(x ?? "").slice(0, 300);
      const pedido = `Crea un libro infantil para colorear con historia. Idea: ${limpio(body.idea)}. Idiomas: ${limpio(body.idiomas)}. Edad: ${limpio(body.edad)}. Exactamente ${num} páginas.
Personajes originales (nunca de marcas, películas ni series), con identidad propia; una enseñanza que salga de lo que pasa, sin sermón. Nada genérico: si algo suena a cliché, cámbialo antes de responder.
${body.juegos ? "Incluye en varias páginas un juego que se resuelva mirando o coloreando el dibujo (contar, buscar, emparejar)." : ""}
Estilo de los dibujos: ${limpio(body.estilo)}.
Texto de cada página: máximo 25 palabras por idioma. Responde SOLO con JSON:
{"titulo":"","subtitulo":"","descripcion":"en el primer idioma","claves":["7 frases"],"categorias":["3 categorías sugeridas de Amazon"],"personaje":"descripción visual detallada en inglés de los personajes","escena_portada":"en inglés","originalidad":{"nota":0,"observaciones":["qué aún es común"]},"paginas":[{"texto":{"nombre del idioma":"texto"},"escena":"en inglés, sin letras"}]}`;
      const r = await api("responses", { model: Deno.env.get("MODELO_TEXTO") || "gpt-6-luna", input: pedido });
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      const texto = (d.output ?? []).flatMap((o: any) => o.content ?? []).map((c: any) => c.text ?? "").join("");
      const plan = JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1));
      if (!Array.isArray(plan.paginas) || !plan.paginas.length) return out({ error: "plan_incompleto" }, 502);
      return out({ plan });
    }
    if (tipo === "dibujo" || tipo === "personaje") {
      const modelo = Deno.env.get("MODELO_IMAGEN") || "gpt-image-2.6-flare";
      const hoja = tipo === "personaje";
      const estilo = hoja
        ? "Character reference sheet for a children's book: every main character full body, front view and side view, flat clear colors, same proportions, white background. No text or letters."
        : body.portada
        ? "Colorful children's book cover illustration, vivid, leave calm space at the top. No text or letters."
        : "Coloring book page for children. Thick clean black outlines only, pure white background, no gray, no shading, no fill, no text or letters.";
      const base = hoja ? null : foto(body.base);
      const ref = hoja ? null : foto(body.ref);
      const cambios = String(body.instrucciones ?? "").slice(0, 400);
      let prompt = `${estilo} Art style: ${String(body.estilo ?? "").slice(0, 100)}. Reader age: ${String(body.edad ?? "").slice(0, 40)}. Characters (keep identical on every page): ${String(body.personaje).slice(0, 1500)}.`;
      if (!hoja) prompt += ` Scene: ${String(body.escena).slice(0, 800)}.`;
      if (base) prompt += ` Edit the first image and keep everything else unchanged. Requested change: ${cambios}.`;
      else if (cambios) prompt += ` Also: ${cambios}.`;
      if (ref) prompt += " The last image is the approved character reference: copy the exact face, body proportions, apparent age, clothing and features of each character. Use it only for the characters, not for its layout or background.";
      const ajustes: Record<string, string | number> = {
        model: modelo,
        prompt,
        size: hoja ? "1536x1024" : TAMANOS.includes(body.tamano) ? body.tamano : "2048x2560",
        quality: "medium",
        output_format: "jpeg",
        output_compression: 92,
      };
      let r: Response;
      if (base || ref) {
        const f = new FormData();
        for (const [k, v] of Object.entries(ajustes)) f.append(k, String(v));
        if (base) f.append("image[]", base, "dibujo.jpg");
        if (ref) f.append("image[]", ref, "personajes.jpg");
        r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: "Bearer " + key }, body: f });
      } else r = await api("images/generations", ajustes);
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      if (!d.data?.[0]?.b64_json) return out({ error: "openai", detalle: "OpenAI no devolvió ninguna imagen." }, 502);
      return out({ imagen: d.data[0].b64_json, modelo, con_referencia: !!ref, version: VERSION });
    }
    return out({ error: "tipo_desconocido" }, 400);
    }
  } catch (e) {
    return out({ error: "interno", detalle: String(e) }, 500);
  }
});
