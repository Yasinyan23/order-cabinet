-- Покупатель (юрлицо-плательщик). В учебных данных реквизиты вымышленные.
CREATE TABLE buyers (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name    text NOT NULL,
  inn     text NOT NULL,
  kpp     text,
  address text NOT NULL,
  email   text NOT NULL,
  note    text
);

-- Две независимые оси статуса: ход обработки и оплата.
CREATE TYPE order_stage AS ENUM ('received', 'matching', 'offer', 'assembling', 'shipped');
CREATE TYPE payment_status AS ENUM ('not_issued', 'awaiting', 'verifying', 'paid');

CREATE TABLE orders (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number     text NOT NULL UNIQUE,
  buyer_id   bigint NOT NULL REFERENCES buyers (id),
  stage      order_stage NOT NULL DEFAULT 'received',
  payment    payment_status NOT NULL DEFAULT 'not_issued',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Сборка и отгрузка начинаются только после оплаты: правило держит и сама БД.
  CONSTRAINT paid_before_assembly CHECK (stage IN ('received', 'matching', 'offer') OR payment = 'paid')
);

CREATE TABLE order_items (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id           bigint NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  position           integer NOT NULL,
  client_name        text NOT NULL,
  supplier_name      text,
  supplier_sku       text,
  quantity           integer NOT NULL CHECK (quantity > 0),
  unit               text NOT NULL,
  -- Деньги — целые копейки. Сумму строки считает БД, вручную её не записать.
  unit_price_kopecks bigint CHECK (unit_price_kopecks >= 0),
  line_total_kopecks bigint GENERATED ALWAYS AS (quantity * unit_price_kopecks) STORED,
  shipping_eta       text,
  status             text NOT NULL CHECK (status IN ('matched', 'pending')),
  -- «Подобрано» ⇔ есть товар поставщика и цена; у ожидающей позиции цены нет (а не 0).
  CONSTRAINT matched_has_offer CHECK (
    (status = 'matched') = (supplier_name IS NOT NULL AND unit_price_kopecks IS NOT NULL)
  ),
  UNIQUE (order_id, position)
);

-- Прототип хранит PDF в БД, чтобы стек поднимался одной командой; в проде — объектное хранилище.
CREATE TABLE invoices (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id       bigint NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  number         text NOT NULL UNIQUE,
  amount_kopecks bigint NOT NULL CHECK (amount_kopecks >= 0),
  filename       text NOT NULL,
  content        bytea NOT NULL,
  note           text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invoices_order_id_idx ON invoices (order_id);

-- Доступ покупателя по ссылке из письма. Храним только SHA-256 токена.
CREATE TABLE order_access_tokens (
  token_hash bytea PRIMARY KEY,
  order_id   bigint NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- История смены статусов: кто, когда, с какого на какой.
CREATE TABLE order_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   bigint NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  axis       text NOT NULL CHECK (axis IN ('stage', 'payment')),
  from_value text,
  to_value   text NOT NULL,
  actor      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_events_order_idx ON order_events (order_id, created_at);
