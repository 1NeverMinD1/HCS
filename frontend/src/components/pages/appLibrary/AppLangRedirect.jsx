import { Navigate, useLocation, useParams } from "react-router-dom";

const LANG_MAP = { ru: "ru", kk: "kk", kz: "kk", en: "en" };

export default function AppLangRedirect() {
  const { search } = useLocation();
  const { type, slug } = useParams();
  const params = new URLSearchParams(search);
  const locale = LANG_MAP[(params.get("lang") || "").toLowerCase()] || "ru";

  params.delete("lang");
  const rest = params.toString();
  const path =
    type && slug ? `/${locale}/app/${type}/${slug}` : `/${locale}/app`;

  return <Navigate to={rest ? `${path}?${rest}` : path} replace />;
}
