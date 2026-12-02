import { forwardRef, useMemo } from "react";
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams as useRRSearchParams,
  type LinkProps as RRLinkProps,
} from "react-router-dom";

export interface AppLinkProps extends Omit<RRLinkProps, "to"> {
  href: string;
}

export const Link = forwardRef<HTMLAnchorElement, AppLinkProps>(function Link(
  { href, ...rest },
  ref,
) {
  return <RouterLink ref={ref} to={href} {...rest} />;
});

export function usePathname(): string {
  const location = useLocation();
  return location.pathname;
}

export function useSearchParams(): URLSearchParams {
  const [params] = useRRSearchParams();
  return params;
}

export function useRouter() {
  const navigate = useNavigate();
  return useMemo(
    () => ({
      push: (href: string) => {
        navigate(href);
      },
      replace: (href: string) => {
        navigate(href, { replace: true });
      },
      back: () => {
        navigate(-1);
      },
      refresh: () => {
        window.dispatchEvent(new CustomEvent("mussy:refresh"));
      },
    }),
    [navigate],
  );
}

export { useParams };
