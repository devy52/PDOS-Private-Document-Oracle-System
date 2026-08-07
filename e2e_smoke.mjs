/**
 * PDOS Smoke Test
 *
 * Quick health check that verifies:
 * 1. The Vite dev server responds with HTML (200)
 * 2. The Supabase project is reachable
 *
 * Usage: node e2e_smoke.mjs
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:5173";
const SUPABASE_URL = "https://uxxlkcejbnlhltfaaheo.supabase.co";

async function main() {
  let failures = 0;

  // 1. Check Vite dev server
  try {
    const res = await fetch(`${BASE_URL}/`);
    if (res.status === 200) {
      const text = await res.text();
      if (text.includes("<div id=\"root\">")) {
        console.log("✅ Vite dev server responds with HTML (200)");
      } else {
        console.log("❌ Vite dev server returned 200 but missing mount target");
        failures++;
      }
    } else {
      console.log(`❌ Vite dev server returned status ${res.status}`);
      failures++;
    }
  } catch (err) {
    console.log(`❌ Vite dev server unreachable: ${err.message}`);
    failures++;
  }

  // 2. Check Supabase reachability
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      headers: { "Accept": "application/json" },
    });
    if (res.status === 401 || res.status === 200) {
      console.log("✅ Supabase project is reachable");
    } else {
      console.log(`❌ Supabase returned unexpected status ${res.status}`);
      failures++;
    }
  } catch (err) {
    console.log(`❌ Supabase unreachable: ${err.message}`);
    failures++;
  }

  if (failures > 0) {
    console.log(`\n❌ ${failures} check(s) failed`);
    process.exit(1);
  } else {
    console.log("\n✅ All smoke tests passed");
    process.exit(0);
  }
}

main();