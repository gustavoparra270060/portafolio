async function getPublicProjects(itsonId) {
  let res;
  try {
    res = await fetch(`${API_BASE}/publicProjects/${encodeURIComponent(itsonId)}`);
  } catch {
    throw new Error("No se pudo conectar con el servidor. Revisa tu conexión.");
  }

  if (res.status === 404) return [];
  if (!res.ok) throw new Error("No se pudieron cargar los proyectos. Inténtalo de nuevo.");

  const data = await res.json();
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.projects)) return data.projects;
  return [];
}
