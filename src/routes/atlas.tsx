import { createFileRoute } from '@tanstack/react-router';
import SpatialMarkets from '@/components/spatial/Markets';

export const Route = createFileRoute('/atlas')({
  ssr: false,
  head: () => ({ meta: [
    {title: "3D Market Atlas — Tron"},
    {name: 'description', content: 'Tron 3d market atlas: an entirely 3D crypto exchange with live venue data, original candlestick charts and practice trading.'},
    {property: 'og:title', content: "3D Market Atlas — Tron"},
    {property: 'og:description', content: 'Explore Tron 3d market atlas in 3D with real market feeds and secured practice order execution.'},
    {property: 'og:type', content: 'website'},
    {name: 'twitter:card', content: 'summary_large_image'},
  ]}),
  component: SpatialMarkets,
});

