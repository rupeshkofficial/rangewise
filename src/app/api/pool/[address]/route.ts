import { loadPoolBundle } from "@/lib/poolBundle";
import { isAddress, errorResponse, publicHeaders } from "@/lib/http";

export const maxDuration = 30;

export async function GET(_req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isAddress(address)) return Response.json({ error: "Invalid pool address" }, { status: 400 });
  try {
    const bundle = await loadPoolBundle(address);
    return Response.json(bundle, { headers: publicHeaders(120, 3600) });
  } catch (e) {
    return errorResponse(e);
  }
}
