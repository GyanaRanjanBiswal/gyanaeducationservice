// Gyana Education Service: Razorpay payments.
// One function handles three jobs, picked by ?action=
//   create  : student presses Buy -> make a Razorpay order
//   verify  : Razorpay checkout finished -> check the signature and unlock the item
//   webhook : Razorpay tells us a payment was captured (unlocks even if the student closed the page)
// Secrets to set in Supabase > Edge Functions > Secrets:
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
// Deploy with "Verify JWT" turned OFF (the function checks the login itself).
import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEY_ID = Deno.env.get("RAZORPAY_KEY_ID") ?? "";
const KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";
const WH_SECRET = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? "";

const db = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function sameText(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function currentUser(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error ? null : data.user;
}

async function hasAccess(userId: string, itemId: string) {
  const { data } = await db.rpc("user_has_access", { p_user: userId, p_item: itemId });
  return data === true;
}

async function unlock(order: { id: string; user_id: string; item_id: string; amount: number }, paymentId: string) {
  await db.from("purchases").upsert({
    user_id: order.user_id, item_id: order.item_id, amount: order.amount,
    source: "razorpay", order_id: order.id, payment_id: paymentId,
  }, { onConflict: "user_id,item_id", ignoreDuplicates: true });
  await db.from("orders").update({ status: "paid", payment_id: paymentId }).eq("id", order.id);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const action = new URL(req.url).searchParams.get("action");

  try {
    // ---------- Razorpay webhook ----------
    if (action === "webhook") {
      const raw = await req.text();
      const sig = req.headers.get("x-razorpay-signature") ?? "";
      if (!WH_SECRET || !sameText(await hmacHex(WH_SECRET, raw), sig)) return json({ error: "bad signature" }, 400);
      const evt = JSON.parse(raw);
      if (evt.event === "payment.captured" || evt.event === "order.paid") {
        const pay = evt.payload?.payment?.entity;
        if (pay?.order_id && pay.status === "captured") {
          const { data: order } = await db.from("orders").select("*").eq("id", pay.order_id).maybeSingle();
          if (order && Number(pay.amount) === order.amount * 100) await unlock(order, pay.id);
        }
      }
      return json({ ok: true });
    }

    const user = await currentUser(req);
    if (!user) return json({ error: "Please log in again." }, 401);
    const body = await req.json().catch(() => ({}));

    // ---------- Create an order ----------
    if (action === "create") {
      const { data: item } = await db.from("items")
        .select("id,title,price,published").eq("id", body.item_id).maybeSingle();
      if (!item || !item.published) return json({ error: "This item is not available." }, 404);
      if (item.price <= 0 || await hasAccess(user.id, item.id)) return json({ granted: true });
      if (!KEY_ID || !KEY_SECRET) return json({ error: "Payments are not set up yet." }, 500);

      const res = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Basic " + btoa(`${KEY_ID}:${KEY_SECRET}`) },
        body: JSON.stringify({
          amount: item.price * 100, currency: "INR",
          receipt: `ges_${Date.now()}`.slice(0, 40),
          notes: { item_id: item.id, user_id: user.id, title: item.title.slice(0, 200) },
        }),
      });
      const order = await res.json();
      if (!res.ok) return json({ error: order?.error?.description ?? "Could not start the payment." }, 502);
      await db.from("orders").insert({ id: order.id, user_id: user.id, item_id: item.id, amount: item.price });

      const { data: prof } = await db.from("profiles").select("full_name,phone").eq("id", user.id).maybeSingle();
      return json({
        order_id: order.id, amount: order.amount, key_id: KEY_ID, title: item.title,
        name: prof?.full_name ?? "", email: user.email ?? "", phone: prof?.phone ?? "",
      });
    }

    // ---------- Verify after checkout ----------
    if (action === "verify") {
      const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = body;
      if (!oid || !pid || !sig) return json({ error: "Missing payment details." }, 400);
      if (!sameText(await hmacHex(KEY_SECRET, `${oid}|${pid}`), sig)) return json({ error: "Payment could not be verified." }, 400);
      const { data: order } = await db.from("orders").select("*").eq("id", oid).eq("user_id", user.id).maybeSingle();
      if (!order) return json({ error: "Order not found." }, 404);
      await unlock(order, pid);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
