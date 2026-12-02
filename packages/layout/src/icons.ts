/** Иконки Layout из общей библиотеки продукта (@coral/icons). */
import { svg } from "@coral/icons";

export const ICON = {
  home: svg("home"),
  catalog: svg("catalog"),
  bag: svg("cart"),
  cart: svg("cart"),
  user: svg("user"),
};

/** Залитые иконки нижнего меню (tabbar="icons", как у маркетплейсов): те же силуэты, что ICON, сплошной заливкой. */
const fill = (body: string) => `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;
export const FILLED = {
  // дом с дверью (вырез двери — край контура)
  home: fill('<path d="M10.7 2.47a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2h-4.5v-6.5a1.5 1.5 0 0 0-1.5-1.5h-2a1.5 1.5 0 0 0-1.5 1.5V21H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 .7-1.53z"/>'),
  catalog: fill('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
  cart: fill('<path d="M1.5 3a1 1 0 0 1 1-1h1.6a1.6 1.6 0 0 1 1.56 1.25L5.9 4.5h14.6a1 1 0 0 1 .97 1.23l-1.67 7.05A2.3 2.3 0 0 1 17.56 14.5H8.3l.27 1.25H18.5a1 1 0 1 1 0 2H8.4a1.8 1.8 0 0 1-1.76-1.42L4.2 4H2.5a1 1 0 0 1-1-1z"/><circle cx="9" cy="20.25" r="1.75"/><circle cx="17.5" cy="20.25" r="1.75"/>'),
  user: fill('<circle cx="12" cy="7.5" r="4.5"/><path d="M4 20c0-3.6 2.9-6.5 6.5-6.5h3c3.6 0 6.5 2.9 6.5 6.5v.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 20.5z"/>'),
};
