import { readEnvFile, updateEnvFile, maskConnectionString } from "./env.mjs";

const API = "https://console.neon.tech/api/v2";

const env = await readEnvFile();
const key = process.env.NEON_API_KEY || env.NEON_API_KEY;
if (!key) {
  console.error("NEON_API_KEY is missing from .env.local");
  process.exit(1);
}

async function api(pathname, options = {}) {
  const response = await fetch(`${API}${pathname}`, {
    ...options,
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { raw: text.slice(0, 400) };
  }
  if (!response.ok) {
    const message = payload?.message || payload?.error || response.statusText;
    throw new Error(`Neon API ${response.status}: ${message}`);
  }
  return payload;
}

async function main() {
  const orgs = await api("/users/me/organizations");
  const org = (orgs.organizations ?? []).find((entry) => /personal/i.test(entry.name ?? "")) ?? orgs.organizations?.[0];
  if (!org) throw new Error("No Neon organization found for this API key.");

  const list = await api(`/projects?org_id=${encodeURIComponent(org.id)}`);
  let project = (list.projects ?? []).find((entry) => entry.name === "claimready");
  if (!project) {
    console.log("No claimready project found. Creating one in aws-us-east-1...");
    const created = await api("/projects", {
      method: "POST",
      body: JSON.stringify({ project: { name: "claimready", region_id: "aws-us-east-1", org_id: org.id } }),
    });
    project = created.project;
    if (created.connection_uris?.length) {
      const uri = created.connection_uris[0].connection_uri;
      await updateEnvFile({ DATABASE_URL: uri });
      console.log(`Created project ${project.id}.`);
      console.log(`DATABASE_URL written to .env.local: ${maskConnectionString(uri)}`);
      return;
    }
  } else {
    console.log(`Found existing project ${project.id} (${project.region_id}).`);
  }

  const branches = await api(`/projects/${project.id}/branches`);
  const branch = (branches.branches ?? []).find((entry) => entry.primary) ?? branches.branches?.[0];
  if (!branch) throw new Error("Could not find a branch in the Neon project.");

  const databases = await api(`/projects/${project.id}/branches/${branch.id}/databases`);
  const roles = await api(`/projects/${project.id}/branches/${branch.id}/roles`);
  const database = (databases.databases ?? []).find((entry) => entry.name === "neondb") ?? databases.databases?.[0];
  const role = (roles.roles ?? []).find((entry) => entry.name.includes("owner")) ?? roles.roles?.[0];
  if (!database || !role) throw new Error("Could not find a database/role in the Neon project.");

  const query = new URLSearchParams({
    branch_id: branch.id,
    database_name: database.name,
    role_name: role.name,
    pooled: "true",
  });
  const connection = await api(`/projects/${project.id}/connection_uri?${query.toString()}`);
  const uri = connection.uri;
  await updateEnvFile({ DATABASE_URL: uri });
  console.log(`Database: ${database.name} | Role: ${role.name} | Pooled: true`);
  console.log(`DATABASE_URL written to .env.local: ${maskConnectionString(uri)}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
