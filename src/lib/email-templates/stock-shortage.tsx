import { Button, Heading, Text } from '@react-email/components';
import { EmailLayout, SITE_URL, styles } from './_shared';
import type { TemplateEntry } from './registry';

interface Props {
  orderId?: string;
  shortages?: { name: string; wanted: number; available: number | null }[];
}
function StockShortageEmail({ orderId, shortages = [] }: Props) {
  const code = orderId ? `#${orderId.slice(0, 8).toUpperCase()}` : '';
  return (
    <EmailLayout preview={`Precisamos ajustar itens do pedido ${code}`}>
      <Heading>Precisamos ajustar seu pedido {code}</Heading>
      <Text style={styles.text}>Seu pagamento foi confirmado, mas alguns itens ficaram sem estoque. Seu pedido foi preservado e a loja já recebeu o aviso.</Text>
      {shortages.map((s, index) => <Text key={index} style={styles.text}>{s.name}: você pediu {s.wanted}, {s.available == null ? "estoque a conferir pela loja" : `havia ${s.available}`}.</Text>)}
      <Text style={styles.text}>Você pode combinar uma substituição com a loja ou pedir o cancelamento dos itens faltantes. Para reembolso, a equipe oferece a escolha entre saldo Sevii e devolução pela forma de pagamento original, seguindo a análise existente.</Text>
      {orderId && <Button href={`${SITE_URL}/orders/${orderId}`}>Acompanhar pedido e falar com a loja</Button>}
      <Text style={styles.muted}>Nenhum item será substituído e nenhum valor será estornado automaticamente sem a definição do atendimento.</Text>
    </EmailLayout>
  );
}
export const template = {
  component: StockShortageEmail,
  subject: 'Seu pedido tem itens sem estoque — Sevii',
  displayName: 'Pendência de estoque em pedido pago',
  previewData: { orderId: 'exemplo', shortages: [{ name: 'Pikachu', wanted: 2, available: 1 }] },
} satisfies TemplateEntry;
