import html from "../../studio/index.html";
import { handle } from "../../studio/cloud/handler.js";

export function onRequest({ request, env }) {
  return handle(request, env, html);
}
