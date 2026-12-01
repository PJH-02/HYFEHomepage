import { NextResponse } from "next/server";
import { query } from "@/lib/db/postgres";
import { normalizeRecruiting } from "@/lib/integration/recruiting";

export async function GET(){const settings=await query<{value:Record<string,unknown>}>("SELECT value FROM site_settings WHERE key='recruiting'");const recruiting=normalizeRecruiting(settings[0]?.value);return NextResponse.json({ok:true,recruiting},{headers:{"Cache-Control":"no-store"}});}
