import { reached } from "../../../lib/shop";

export const dynamic = "force-dynamic";

// The shop's own log, for showing what did and did not get through to it.
export async function GET() {
    return Response.json(reached());
}
