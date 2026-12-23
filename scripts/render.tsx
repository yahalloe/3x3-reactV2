import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { AnimePage } from "../src/components/AnimePage";
import App from "../src/App";
import { ContentProvider } from "../src/content/ContentProvider";

export function render(path: string) {
  return renderToString(<StaticRouter location={path}><ContentProvider><App AnimePage={AnimePage} /></ContentProvider></StaticRouter>);
}
