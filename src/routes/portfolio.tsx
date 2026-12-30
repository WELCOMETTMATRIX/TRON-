import { createFileRoute } from '@tanstack/react-router';
import SpatialAccount from '@/components/spatial/Account';

export const Route = createFileRoute('/portfolio')({
  ssr: false,
  head: () => ({ meta: [
    {title: "Assets — Tron"},
    {name: 'description', content: 'Tron assets: an entirely 3D crypto exchange with live venue data, original candlestick charts and practice trading.'},
    {property: 'og:title', content: "Assets — Tron"},
    {property: 'og:description', content: 'Explore Tron assets in 3D with real market feeds and secured practice order execution.'},
    {property: 'og:type', content: 'website'},
    {name: 'twitter:card', content: 'summary_large_image'},
  ]}),
  component: SpatialAccount,
});

