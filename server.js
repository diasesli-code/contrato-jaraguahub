const express = require('express');
const cors = require('cors');
const path = require('path');
const { MercadoPagoConfig, Payment } = require('mercadopago');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || '';
const MP_PUBLIC_KEY = process.env.MP_PUBLIC_KEY || '';
const MODO_GRATUITO = process.env.MODO_GRATUITO === 'true';
const VALOR_CONTRATO = MODO_GRATUITO ? 0 : 7.90;

const client = MP_ACCESS_TOKEN ? new MercadoPagoConfig({ accessToken: MP_ACCESS_TOKEN }) : null;

app.get('/ads.txt', (req, res) => {
  res.type('text/plain');
  res.send('google.com, pub-8825698523285344, DIRECT, f08c47fec0942fa0\n');
});

app.get('/api/config', (req, res) => {
  res.json({
    publicKey: MP_PUBLIC_KEY,
    valor: VALOR_CONTRATO,
    modoGratuito: MODO_GRATUITO
  });
});

app.post('/api/criar-pagamento', async (req, res) => {
  try {
    // Máscara de gratuidade controlada pelo EasyPanel
    if (MODO_GRATUITO) {
      return res.json({
        id: 'teste-gratuito-' + Date.now(),
        status: 'approved',
        status_detail: 'accredited',
        qr_code: null,
        qr_code_base64: null
      });
    }

    if (!client) {
      return res.status(500).json({ error: 'Chaves do Mercado Pago não configuradas no Easypanel.' });
    }
    const { formData, email, nome } = req.body;
    const payment = new Payment(client);

    const paymentData = {
      transaction_amount: VALOR_CONTRATO,
      description: 'Contrato Profissional A4 com Anexos - Jaragua Hub',
      payment_method_id: formData.payment_method_id,
      payer: {
        email: email || formData.payer?.email || 'cliente@jaraguahub.com.br',
        first_name: nome || 'Cliente'
      }
    };

    if (formData.token) paymentData.token = formData.token;
    if (formData.installments) paymentData.installments = Number(formData.installments);
    if (formData.issuer_id) paymentData.issuer_id = formData.issuer_id;
    if (formData.payer?.identification) {
      paymentData.payer.identification = formData.payer.identification;
    }

    const result = await payment.create({ body: paymentData });

    res.json({
      id: result.id,
      status: result.status,
      status_detail: result.status_detail,
      qr_code: result.point_of_interaction?.transaction_data?.qr_code || null,
      qr_code_base64: result.point_of_interaction?.transaction_data?.qr_code_base64 || null
    });
  } catch (error) {
    console.error('Erro Mercado Pago:', error);
    res.status(500).json({ error: 'Erro ao processar pagamento', detalhes: error.message });
  }
});

app.get('/api/status-pagamento/:id', async (req, res) => {
  try {
    if (MODO_GRATUITO || String(req.params.id).startsWith('teste-gratuito')) {
      return res.json({ id: req.params.id, status: 'approved' });
    }

    if (!client) return res.status(500).json({ error: 'Servidor não configurado.' });
    const payment = new Payment(client);
    const result = await payment.get({ id: req.params.id });
    res.json({ id: result.id, status: result.status });
  } catch (error) {
    res.status(500).json({ error: 'Erro ao consultar status' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 80;
app.listen(PORT, () => {
  console.log(`ContratoPro Jaragua Hub rodando na porta ${PORT} | Modo Gratuito: ${MODO_GRATUITO}`);
});
