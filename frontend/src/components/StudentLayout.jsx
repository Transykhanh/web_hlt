import { Outlet } from "react-router-dom";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import "./StudentLayout.css";

export default function StudentLayout() {
  return <div className="student-layout"><SiteHeader/><div className="student-layout-content"><Outlet/></div><SiteFooter/></div>;
}
