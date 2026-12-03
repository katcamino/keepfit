CREATE TABLE IF NOT EXISTS keepfit_state (
    id TINYINT UNSIGNED PRIMARY KEY,
    payload JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO keepfit_state (id, payload)
VALUES (1, '{"users":[],"teams":[],"checks":[],"metrics":[],"experts":[],"notices":[],"season":"Питание","draw":{"finalized":false}}');
