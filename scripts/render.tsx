import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import App from "../src/App";
import { ContentProvider } from "../src/content/ContentProvider";

export function render(path: string) {
  return renderToString(<StaticRouter location={path}><ContentProvider><App /></ContentProvider></StaticRouter>);
}
