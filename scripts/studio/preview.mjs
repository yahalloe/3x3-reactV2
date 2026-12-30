// Isolated development server. No real credentials, account changes or deploys.
import { createServer } from "vite";
import { readFile } from "node:fs/promises";
import { createArchive } from "./database.mjs";

const db = await createArchive();
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const user = "00000000-0000-0000-0000-000000000001";
const load = async (name) => JSON.parse(await readFile(new URL("../" + name + ".json", import.meta.url)));
await db.exec("truncate public.anime, public.collections, public.site_settings");
const settings = await load("settings");
await rows(
  "insert into site_settings(home_title,archive_label,about_title,about_body,footer_text) values ($1,$2,$3,$4,$5)",
  [settings.homeTitle, settings.archiveLabel, settings.aboutTitle, settings.aboutBody, settings.footerText],
);
const ids = new Map();
for (const c of await load("shelves")) {
  const [row] = await rows(
    "insert into collections(slug,title,description,eyebrow,cover_image_url,sort_order,is_published) values ($1,$2,$3,$4,$5,$6,true) returning id",
    [c.slug, c.title, c.description, c.eyebrow, c.coverImageUrl, c.sortOrder],
  );
  ids.set(c.slug, row.id);
}
for (const a of await load("published")) {
  await rows(
    `insert into anime(id,collection_id,slug,title,card_image_url,detail_image_url,synopsis,
    editor_note,streaming_providers,sort_order,artwork_locked,focal_x,focal_y,is_published)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true)`,
    [
      a.id,
      ids.get(a.collectionSlug),
      a.slug,
      a.title,
      a.cardImageUrl,
      a.detailImageUrl,
      a.synopsis,
      a.editorNote,
      a.streamingProviders,
      a.sortOrder,
      a.artworkLocked,
      a.focalX,
      a.focalY,
    ],
  );
}
await db.exec(`insert into auth.users values('${user}'); insert into content_admins(user_id) values('${user}');
  select set_config('request.jwt.claim.sub','${user}',false); set role authenticated;`);

// Only the operations used by Studio, using the same SQL functions as production.
async function handle(method, table, query, body) {
  const eq = (name) => query.get(name)?.slice(3);
  if (method === "GET") {
    switch (table) {
      case "content_admins":
        return rows("select user_id from content_admins");
      case "site_settings":
        return rows("select * from site_settings");
      case "collections":
      case "anime":
        return eq("id")
          ? rows("select * from " + table + " where id=$1", [eq("id")])
          : rows("select * from " + table + " order by sort_order");
      case "editor_drafts":
        return eq("entity")
          ? rows("select * from editor_drafts where entity=$1 and entity_id=$2", [
              eq("entity"),
              eq("entity_id"),
            ])
          : rows("select * from editor_drafts order by updated_at desc");
      case "content_revisions":
        return rows("select * from content_revisions order by id desc limit 50");
    }
  }
  if (method === "POST" && table === "rpc/save_editor_draft")
    return (
      await rows("select save_editor_draft($1,$2,$3,$4,$5) as value", [
        body.p_entity,
        body.p_entity_id,
        body.p_payload,
        body.p_base_revision,
        body.p_expected_revision,
      ])
    )[0].value;
  if (method === "POST" && table === "rpc/publish_editor_draft")
    return (
      await rows("select publish_editor_draft($1,$2,$3) as value", [
        body.p_entity,
        body.p_entity_id,
        body.p_expected_revision,
      ])
    )[0].value;
  if (method === "POST" && table === "rpc/arrange_shelf")
    return (
      await rows("select arrange_shelf($1,$2) as value", [
        body.p_collection_id,
        JSON.stringify(body.p_moves),
      ])
    )[0].value;
  if (method === "DELETE" && table === "editor_drafts")
    return rows(
      "delete from editor_drafts where entity=$1 and entity_id=$2 and revision=$3 returning revision",
      [eq("entity"), eq("entity_id"), eq("revision")],
    );
  if (method === "PATCH" && ["anime", "collections"].includes(table))
    return rows(
      "update " +
        table +
        " set deleted_at=$1,is_published=false,sort_order=coalesce($2,sort_order) where id=$3 and revision=$4 returning id",
      [body.deleted_at, body.sort_order ?? null, eq("id"), eq("revision")],
    );
  throw Error("This operation is unavailable in the local preview.");
}
const port = Number(process.env.STUDIO_PORT || 5173);
const origin = "http://127.0.0.1:" + port;
const server = await createServer({
  mode: "studio",
  envFile: false,
  server: { host: "127.0.0.1", port, strictPort: true, cors: false },
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(origin),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("preview"),
  },
  plugins: [
    {
      name: "disposable-studio",
      enforce: "pre",
      apply: "serve",
      // This plugin is never imported by the normal dev server or build.
      load(id) {
        if (!id.endsWith("/src/lib/supabase.ts")) return;
        return `import { createClient } from '@supabase/supabase-js';
        export const isSupabaseConfigured=true;
        export const supabase=createClient('${origin}','preview',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
        supabase.auth.getUser=async()=>({data:{user:{id:'${user}',email:'local@preview.invalid'}}});`;
      },
      configureServer(server) {
        server.middlewares.use("/rest/v1", async (req, res) => {
          if (
            req.headers.host !== "127.0.0.1:" + port ||
            (req.headers.origin && req.headers.origin !== origin) ||
            req.headers.apikey !== "preview"
          ) {
            res.writeHead(403).end();
            return;
          }
          res.setHeader("Content-Type", "application/json");
          try {
            const url = new URL(req.url, origin);
            let data = "";
            for await (const chunk of req) data += chunk;
            let result = await handle(
              req.method,
              url.pathname.slice(1),
              url.searchParams,
              JSON.parse(data || "{}"),
            );
            if (Array.isArray(result) && req.headers.accept?.includes("vnd.pgrst.object")) {
              if (result.length > 1 || (!result.length && req.method !== "GET"))
                throw Error("Record changed. Refresh and try again.");
              result = result[0] ?? null;
            }
            res.end(JSON.stringify(result));
          } catch (error) {
            res.statusCode = 400;
            res.end(JSON.stringify({ message: error.message, code: error.code }));
          }
        });
      },
    },
  ],
});
await server.listen();
console.log("Local Studio preview (temporary data): " + origin + "/admin");
