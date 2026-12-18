import { Navigate, useParams } from "react-router-dom";
import { NotFound } from "./NotFound";
import { PageSkeleton } from "../components/PageSkeleton";
import { useContent } from "../content/ContentProvider";

export function CollectionPage({collectionSlug}: {collectionSlug?:string}) {
  const {slug}=useParams();
  const {getCollection,loading}=useContent();
  const collection=getCollection(collectionSlug ?? slug ?? "");
  if (!collection) return loading ? <PageSkeleton/> : <NotFound/>;
  return <Navigate replace to={collection.slug==="favorites" ? "/" : "/?shelf="+encodeURIComponent(collection.slug)}/>;
}
