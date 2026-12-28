/**
 * Colunas de `orders` para telas que listam muitos pedidos de uma vez.
 *
 * É a tabela inteira menos `pix_qr_code_base64` e `pix_qr_code`: a imagem do QR
 * pesa mais que todo o resto do pedido e só é usada na tela de pagamento.
 * Ao criar uma coluna nova em `orders` que alguma lista precise, acrescente aqui.
 */
export const ORDER_LIST_COLUMNS =
  "id,user_id,status,shipping_method,shipping_cost_cents,subtotal_cents,total_cents,recipient_name,cpf,phone,email,cep,street,number,complement,neighborhood,city,state,notes,stripe_session_id,stripe_payment_intent,created_at,updated_at,discount_cents,coupon_code,payment_method,mercadopago_payment_id,pix_expires_at,stock_reservation_expires_at,pre_cancel_status,tracking_code,superfrete_service_id,superfrete_service_name,superfrete_order_id,superfrete_label_url,superfrete_status,superfrete_error,carrier,tracking_url,arte_em_cards_code,refunded_cents,wallet_deduction_cents,points_earned,points_redeemed,points_discount_cents,bundle_discount_cents,coupon_discount_cents,pix_discount_cents,stock_decremented,origin,auction_id,scheduled_at,schedule_kind,hand_delivery_fee_status,reschedule_required,schedule_reopened_at,schedule_history,event_id,buyer_received_at,buyer_received_by,shipping_edited_by_admin_at,shipping_edit_history,manual_created_by,manual_created_by_email,manual_created_at,manual_source,payment_paid_at,payment_note,manual_adjustments,event_added_manually_at,event_added_by,event_previous,hand_delivery_fee_history,hand_delivery_fee_confirmed_at,hand_delivery_fee_confirmed_by,store_credit_cents,finance_settled_at,fulfillment_group_id,fulfillment_service_order_id,fulfillment_group_code,is_group_primary,fulfillment_data,fulfillment_history,fulfillment_operation_key";
