import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default async function Page() {
    const jar = await cookies();
    if (!jar.get("session")?.value.startsWith("demo-staff")) {
        redirect("/login");
    }
    return <h1>Your account</h1>;
}
