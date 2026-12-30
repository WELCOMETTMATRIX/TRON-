import { createFileRoute } from '@tanstack/react-router';
import SpatialMarkets from '@/components/spatial/Markets';

export const Route = createFileRoute('/')({
  ssr: false,
  head: () => ({ meta: [
    {title: "Markets — Tron"},
    {name: 'description', content: 'Tron markets: an entirely 3D crypto exchange with live venue data, original candlestick charts and practice trading.'},
    {property: 'og:title', content: "Markets — Tron"},
    {property: 'og:description', content: 'Explore Tron markets in 3D with real market feeds and secured practice order execution.'},
    {property: 'og:type', content: 'website'},
    {name: 'twitter:card', content: 'summary_large_image'},
  ]}),
  component: SpatialMarkets,
});

