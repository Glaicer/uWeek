import { authorizeApiRequest } from "./api-access";
import { ApiError, apiErrorResponse } from "./api-errors";
import { createOpenApiDocument } from "./openapi";
import {
  createList,
  createTask,
  deleteList,
  deleteTask,
  getTask,
  listLists,
  moveList,
  queryTasks,
  renameList,
  updateTask,
} from "./planner";
import { scopeQuery } from "./planner-schemas";

const prefix = "/api/v1";
const noStore = { "Cache-Control": "no-store" };

const json = (
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) => Response.json(body, { status, headers: { ...noStore, ...headers } });

const empty = () => new Response(null, { status: 204, headers: noStore });

function notFound(): never {
  throw new ApiError("not_found", "Resource not found");
}

function methodNotAllowed(methods: string[]): never {
  throw new ApiError("method_not_allowed", "Method not allowed", {
    Allow: methods.join(", "),
  });
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new ApiError("invalid_request", "Invalid path");
  }
}

function segmentsOf(pathname: string): string[] {
  if (!pathname.startsWith(`${prefix}/`)) return [];
  const segments = pathname
    .slice(prefix.length + 1)
    .split("/")
    .map(decodeSegment);
  return segments.some((segment) => segment === "") ? [] : segments;
}

function queryOf(url: URL): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [key, value] of url.searchParams) {
    if (key in query)
      throw new ApiError("invalid_request", "Repeated query parameter");
    query[key] = value;
  }
  return query;
}

function requireEmptyQuery(query: Record<string, string>): void {
  if (Object.keys(query).length > 0)
    throw new ApiError(
      "invalid_request",
      "This operation does not accept query parameters",
    );
}

async function jsonBody(request: Request): Promise<unknown> {
  const mediaType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (mediaType !== "application/json")
    throw new ApiError(
      "unsupported_media_type",
      "Content-Type must be application/json",
    );
  try {
    return await request.json();
  } catch {
    throw new ApiError("invalid_request", "Invalid JSON");
  }
}

export async function handleApiRequest(
  request: Request,
  now: Date,
): Promise<Response> {
  try {
    return await dispatch(request, now);
  } catch (error) {
    return apiErrorResponse(error);
  }
}

type Context = {
  userId: string;
  id: string;
  query: Record<string, string>;
  request: Request;
  now: Date;
};
type Handler = (context: Context) => Promise<Response>;
type Route = { path: string[]; methods: Record<string, Handler> };

const noQuery =
  (handler: Handler): Handler =>
  (context) => {
    requireEmptyQuery(context.query);
    return handler(context);
  };

const setCompleted = (completed: boolean) =>
  noQuery(async ({ userId, id }) =>
    json(await updateTask(userId, id, { completed })),
  );

const routes: Route[] = [
  {
    path: ["tasks"],
    methods: {
      GET: async ({ userId, query, now }) =>
        json(await queryTasks(userId, query, now)),
      POST: noQuery(async ({ userId, request }) => {
        const task = await createTask(userId, await jsonBody(request));
        return json(task, 201, { Location: `${prefix}/tasks/${task.id}` });
      }),
    },
  },
  {
    path: ["tasks", ":id"],
    methods: {
      GET: noQuery(async ({ userId, id, now }) =>
        json(await getTask(userId, id, now)),
      ),
      PATCH: async ({ userId, id, query, request }) =>
        json(
          await updateTask(
            userId,
            id,
            await jsonBody(request),
            scopeQuery.parse(query).scope,
          ),
        ),
      DELETE: async ({ userId, id, query }) => {
        await deleteTask(userId, id, scopeQuery.parse(query).scope);
        return empty();
      },
    },
  },
  { path: ["tasks", ":id", "complete"], methods: { POST: setCompleted(true) } },
  {
    path: ["tasks", ":id", "uncomplete"],
    methods: { POST: setCompleted(false) },
  },
  {
    path: ["tasks", ":id", "move"],
    methods: {
      POST: noQuery(async ({ userId, id, request }) =>
        json(
          await updateTask(userId, id, { placement: await jsonBody(request) }),
        ),
      ),
    },
  },
  {
    path: ["lists"],
    methods: {
      GET: noQuery(async ({ userId }) => json(await listLists(userId))),
      POST: noQuery(async ({ userId, request }) =>
        json(await createList(userId, await jsonBody(request)), 201),
      ),
    },
  },
  {
    path: ["lists", ":id"],
    methods: {
      PATCH: noQuery(async ({ userId, id, request }) =>
        json(await renameList(userId, id, await jsonBody(request))),
      ),
      DELETE: noQuery(async ({ userId, id }) => {
        await deleteList(userId, id);
        return empty();
      }),
    },
  },
  {
    path: ["lists", ":id", "move"],
    methods: {
      POST: noQuery(async ({ userId, id, request }) => {
        await moveList(userId, id, await jsonBody(request));
        return empty();
      }),
    },
  },
];

function routeOf(segments: string[]): Route {
  const route = routes.find(
    ({ path }) =>
      path.length === segments.length &&
      path.every((part, index) => part === ":id" || part === segments[index]),
  );
  return route ?? notFound();
}

function allowed(route: Route): string[] {
  return Object.keys(route.methods).flatMap((method) =>
    method === "GET" ? ["GET", "HEAD"] : [method],
  );
}

async function dispatch(request: Request, now: Date): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === `${prefix}/openapi.json`) {
    if (request.method !== "GET" && request.method !== "HEAD")
      methodNotAllowed(["GET", "HEAD"]);
    return Response.json(createOpenApiDocument());
  }

  const { userId } = await authorizeApiRequest(request);
  const segments = segmentsOf(url.pathname);
  const query = queryOf(url);
  const route = routeOf(segments);
  const method = request.method === "HEAD" ? "GET" : request.method;
  if (!Object.hasOwn(route.methods, method)) methodNotAllowed(allowed(route));
  return route.methods[method]({
    userId,
    id: segments[1],
    query,
    request,
    now,
  });
}
