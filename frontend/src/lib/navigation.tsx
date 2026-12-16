// Navigation for the React interface, on React Router: links, the current
// address, and moving between pages. `refresh()` loads the current page's
// data again from Django (what router.refresh() did in Next.js).
import type { AnchorHTMLAttributes, ReactNode } from "react";
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useRevalidator,
  useSearchParams as useRouterSearchParams,
} from "react-router";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  replace?: boolean;
  children?: ReactNode;
};

// Links to the site's own pages move inside the app; anything else
// (another site, a file, a download, Django's own browser addresses) is a
// plain link.
const djangoPaths = /^\/(api|uploads|order-files|review-images|home-videos|media)\//;
const internal = (href: string) =>
  href.startsWith("/") && !href.startsWith("//") && !djangoPaths.test(href);

export default function Link({ href, replace, children, ...rest }: LinkProps) {
  if (!internal(href) || rest.target === "_blank" || rest.download !== undefined)
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  return (
    <RouterLink to={href} replace={replace} {...rest}>
      {children}
    </RouterLink>
  );
}

export function useRouter() {
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  return {
    push: (href: string) =>
      internal(href) ? navigate(href) : window.location.assign(href),
    replace: (href: string) =>
      internal(href)
        ? navigate(href, { replace: true })
        : window.location.replace(href),
    refresh: () => {
      void revalidator.revalidate();
    },
    back: () => navigate(-1),
  };
}

export function usePathname() {
  return useLocation().pathname;
}

export function useSearchParams() {
  return useRouterSearchParams()[0];
}
