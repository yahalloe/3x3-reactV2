import "../styles/globals.css";
import { AboutmeBody } from "../components/AboutmeBody";
import { AboutmeFooter } from "../components/AboutmeFooter";

export function About() {
  return (
    <div className="black-333">
      <AboutmeBody />
      <AboutmeFooter />
    </div>
  );
}
