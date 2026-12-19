import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './HomeNavigation.css';
import { HOME_NAVIGATION_MENUS, type HomeNavigationItem } from './homeContent';

interface HomeNavigationProps {
  isOpen: boolean;
  showAuthLinks: boolean;
}

export function HomeNavigation({ isOpen, showAuthLinks }: HomeNavigationProps) {
  return (
    <nav className={isOpen ? 'nav-links is-open' : 'nav-links'} aria-label="Điều hướng chính">
      <a className="active" href="#top">
        Trang chủ
      </a>
      {HOME_NAVIGATION_MENUS.map((menu) => (
        <NavigationDropdown key={menu.label} {...menu} />
      ))}
      {showAuthLinks && (
        <div className="mobile-nav-actions">
          <Link className="mobile-login-link" to="/login">
            Đăng nhập
          </Link>
          <Link className="button button-small" to="/register?role=STUDENT">
            Đăng ký miễn phí
          </Link>
        </div>
      )}
    </nav>
  );
}

function NavigationDropdown({ label, items }: { label: string; items: readonly HomeNavigationItem[] }) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !dropdownRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer);
  }, [open]);

  return (
    <div ref={dropdownRef} className={open ? 'nav-dropdown is-open' : 'nav-dropdown'}>
      <button
        type="button"
        className="nav-dropdown-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span>{label}</span>
        <span className="nav-chevron" aria-hidden="true" />
      </button>
      <div className="nav-dropdown-menu">
        {items
          .filter((item) => !item.label.startsWith('Chatbot'))
          .map((item) => {
            const href = item.label.startsWith('Liên hệ') ? 'mailto:ptittutor@gmail.com' : item.href;
            return href.startsWith('/') ? (
              <Link to={href} key={item.label} onClick={() => setOpen(false)}>
                {item.label}
              </Link>
            ) : (
              <a href={href} key={item.label} onClick={() => setOpen(false)}>
                {item.label}
              </a>
            );
          })}
      </div>
    </div>
  );
}
