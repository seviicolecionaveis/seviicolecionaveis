# Estoque de painéis, lacrados e videogames antes do controle de reservas (16/12/2026)

A mudança é só aditiva (tabela nova `product_stock_reservations` e função `product_reserve_order`);
nenhum estoque, produto ou pedido é alterado. Para desfazer: remover a chamada em
`reserveStockForOrder` e esvaziar a tabela de reservas. Estoque no momento da mudança:

| tabela | id | estoque | ativo |
| --- | --- | --- | --- |
| panels | 8490359a-63b2-4e3d-b258-1ead352d0cfe | 1 | sim |
| sealed_products | 047b32ce-b4f7-4e83-b0c3-fe8ebe8275ea | 0 | sim |
| sealed_products | 0b4dfe72-5bbc-4a0e-8146-f67d548dd8b3 | 0 | não |
| sealed_products | 35644474-b572-4965-bba3-03c8932baa31 | 2 | sim |
| sealed_products | 3c507a65-1247-4093-bd06-e1618ea9fd1b | 1 | sim |
| sealed_products | 3e06f972-1abb-4d79-92ec-490894e00480 | 1 | sim |
| sealed_products | 4860a035-9486-4678-b66e-4adbbd779402 | 0 | sim |
| sealed_products | 49dda110-5d76-490c-a745-84d1473120a5 | 0 | sim |
| sealed_products | 5b8db6b3-932a-4bd1-892a-768499be4377 | 1 | sim |
| sealed_products | 6159390a-b945-424c-a1c9-d952b4d9828b | 0 | sim |
| sealed_products | 64224b90-fab9-4a73-b961-9e5682e9d6d4 | 8 | sim |
| sealed_products | 661183e4-68bb-4739-b04a-c7caffd5ff57 | 0 | sim |
| sealed_products | 6911dba6-2815-4cb9-ae72-841e7bd88876 | 1 | sim |
| sealed_products | 6913514f-057f-4234-b522-d98f94548068 | 0 | sim |
| sealed_products | 89eb13bd-6ec4-4586-b2dc-506bc11c31ff | 0 | sim |
| sealed_products | a8b8cb09-c377-4689-aed4-d43abcdde989 | 0 | sim |
| sealed_products | b7f0669d-8f99-4d82-aa87-65a8cc052dc4 | 0 | sim |
| sealed_products | db7e5bda-16ed-4219-84ef-81c68e90a86e | 0 | sim |
| sealed_products | e2ed3bdf-0de1-4e35-aca1-d67db8e0a49b | 4 | sim |
| sealed_products | e41a43d9-c810-443d-8ad0-fe00ded10048 | 6 | sim |
| sealed_products | ef2a6d1b-dd90-465f-8f51-c60c5f6a8284 | 0 | sim |
| videogames | b3861138-28bd-4492-ab29-b372e0fc7ba9 | 0 | sim |
