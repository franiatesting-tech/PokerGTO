use postflop_solver::*;
use serde::Deserialize;
use serde_json::{json, Value};
use wasm_bindgen::prelude::*;
#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Input {
    board: String,
    oop: String,
    ip: String,
    pot: f64,
    stack: f64,
    bet_sizes: String,
    raise_sizes: String,
    rake_rate: f64,
    rake_cap: f64,
    unit: f64,
    bonus: f64,
    #[serde(default)]
    round_rake: bool,
    #[serde(default)]
    added_lines: Vec<Vec<String>>,
    #[serde(default)]
    locked: Vec<Lock>,
    /// Almacenamiento comprimido de 16 bits del vendor (allocate_memory(true)).
    #[serde(default)]
    compress: bool,
    /// Presupuesto de memoria en MiB (por defecto 192, máximo 1024).
    #[serde(default)]
    memory_limit_mb: Option<f64>,
}
const DEFAULT_LIMIT_MB: f64 = 192.0;
fn limit_mb(input: &Input) -> f64 {
    input.memory_limit_mb.unwrap_or(DEFAULT_LIMIT_MB).clamp(16.0, 1024.0)
}
#[derive(Deserialize, Clone)]
struct Lock {
    path: Vec<usize>,
    frequencies: Vec<f32>,
}
fn js(s: impl ToString) -> JsValue {
    JsValue::from_str(&s.to_string())
}
fn action_value(a: &Action, unit: f64) -> Value {
    match a {
        Action::Fold => json!({"label":"Fold","kind":"fold","amount":0}),
        Action::Check => json!({"label":"Check","kind":"check","amount":0}),
        Action::Call => json!({"label":"Call","kind":"call","amount":0}),
        Action::Bet(n) => {
            json!({"label":format!("Bet {:.2} bb",*n as f64/unit),"kind":"bet","amount":*n as f64/unit})
        }
        Action::Raise(n) => {
            json!({"label":format!("Raise a {:.2} bb",*n as f64/unit),"kind":"raise","amount":*n as f64/unit})
        }
        Action::AllIn(n) => {
            json!({"label":format!("All-in {:.2} bb",*n as f64/unit),"kind":"allin","amount":*n as f64/unit})
        }
        _ => json!({"label":"Chance"}),
    }
}
fn decoded(s: &str) -> Result<Action, String> {
    match s {
        "X" => Ok(Action::Check),
        "F" => Ok(Action::Fold),
        "C" => Ok(Action::Call),
        _ => {
            let n = s
                .get(1..)
                .ok_or("Acción vacía")?
                .parse::<i32>()
                .map_err(|_| "Tamaño inválido")?;
            match s.chars().next() {
                Some('B') => Ok(Action::Bet(n)),
                Some('R') => Ok(Action::Raise(n)),
                Some('A') => Ok(Action::AllIn(n)),
                _ => Err("Acción inválida".into()),
            }
        }
    }
}
/// Construye el juego sin reservar memoria. Devuelve también los errores de
/// las líneas añadidas (una línea inválida no invalida el resto del árbol).
fn prepare(input: &Input) -> Result<(PostFlopGame, Vec<String>), String> {
    let board = input
        .board
        .split_whitespace()
        .map(card_from_str)
        .collect::<Result<Vec<_>, _>>()?;
    if board.len() < 3 || board.len() > 5 {
        return Err("Board: 3, 4 o 5 cartas".into());
    }
    if input.unit <= 0.0
        || input.pot <= 0.0
        || input.stack <= 0.0
        || input.rake_rate < 0.0
        || input.rake_rate > 0.2
        || input.rake_cap < 0.0
        || input.bonus < 0.0
        || input.bonus > input.pot
    {
        return Err("Parámetros fuera de límites".into());
    }
    let size = BetSizeOptions::try_from((input.bet_sizes.as_str(), input.raise_sizes.as_str()))?;
    // Menú de PokerLab: 1/3, 2/3, bote, overbet 120 % y all-in (apuesta y raise).
    if size.bet.len() > 5 || size.raise.len() > 5 {
        return Err("Máximo 5 tamaños de apuesta y 5 de raise (menú de PokerLab)".into());
    }
    let config = CardConfig {
        range: [input.oop.parse()?, input.ip.parse()?],
        flop: board[..3].try_into().unwrap(),
        turn: if board.len() > 3 { board[3] } else { NOT_DEALT },
        river: if board.len() > 4 { board[4] } else { NOT_DEALT },
    };
    let tree = TreeConfig {
        initial_state: if board.len() == 3 {
            BoardState::Flop
        } else if board.len() == 4 {
            BoardState::Turn
        } else {
            BoardState::River
        },
        starting_pot: (input.pot * input.unit).round() as i32,
        effective_stack: (input.stack * input.unit).round() as i32,
        rake_rate: input.rake_rate,
        rake_cap: input.rake_cap * input.unit,
        flop_bet_sizes: [size.clone(), size.clone()],
        turn_bet_sizes: [size.clone(), size.clone()],
        river_bet_sizes: [size.clone(), size],
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold: 0.0,
        force_allin_threshold: 0.0,
        merging_threshold: 0.0,
    };
    let mut action_tree = ActionTree::new(tree)?;
    let mut line_errors = Vec::new();
    for line in &input.added_lines {
        let actions = match line.iter().map(|s| decoded(s)).collect::<Result<Vec<_>, _>>() {
            Ok(a) => a,
            Err(e) => {
                line_errors.push(format!("{}: {}", line.join(" "), e));
                continue;
            }
        };
        if let Err(e) = action_tree.add_line(&actions) {
            // Si el tamaño ya existe en el árbol estándar no hace falta añadirlo.
            if !e.starts_with("Action already exists") {
                line_errors.push(format!("{}: {}", line.join(" "), e));
            }
        }
    }
    let mut g = PostFlopGame::with_config(config, action_tree)?;
    g.rake_excluded = input.bonus * input.unit;
    g.rake_round_unit = if input.round_rake { 1.0 } else { 0.0 };
    Ok((g, line_errors))
}
fn build(input: &Input) -> Result<(PostFlopGame, Vec<String>), String> {
    let (mut g, line_errors) = prepare(input)?;
    let (plain, packed) = g.memory_usage();
    let mem = if input.compress { packed } else { plain };
    let limit = limit_mb(input);
    if mem as f64 > limit * 1024.0 * 1024.0 {
        return Err(format!("El árbol requiere {:.1} MB. Límite {:.0} MB; reduce rangos, tamaños o empieza en turn/river.",mem as f64/1048576.0, limit));
    }
    g.allocate_memory(input.compress);
    for lock in &input.locked {
        checked_history(&mut g, &lock.path)?;
        if g.is_chance_node() || g.is_terminal_node() {
            return Err("Lock requiere nodo de decisión".into());
        }
        let n = g.available_actions().len();
        if lock.frequencies.len() != n
            || lock.frequencies.iter().any(|x| !x.is_finite() || *x < 0.0)
            || (lock.frequencies.iter().sum::<f32>() - 1.0).abs() > 0.0001
        {
            return Err("Lock: frecuencias por acción deben sumar 1".into());
        }
        let nh = g.private_cards(g.current_player()).len();
        let v = lock
            .frequencies
            .iter()
            .flat_map(|f| std::iter::repeat(*f).take(nh))
            .collect::<Vec<_>>();
        g.lock_current_strategy(&v);
    }
    g.back_to_root();
    Ok((g, line_errors))
}
/// Estimación de memoria sin reservarla: permite avisar antes de resolver.
#[wasm_bindgen]
pub fn estimate(config: &str) -> Result<String, JsValue> {
    let input: Input = serde_json::from_str(config).map_err(js)?;
    let (g, line_errors) = prepare(&input).map_err(js)?;
    let (plain, packed) = g.memory_usage();
    Ok(json!({"uncompressed":plain,"compressed":packed,"limitBytes":limit_mb(&input)*1048576.0,"combos":[g.private_cards(0).len(),g.private_cards(1).len()],"lineErrors":line_errors}).to_string())
}
fn checked_history(g: &mut PostFlopGame, path: &[usize]) -> Result<(), String> {
    g.back_to_root();
    for &x in path {
        if g.is_terminal_node() {
            return Err("La ruta atraviesa un terminal".into());
        }
        if g.is_chance_node() {
            if x >= 52 || g.possible_cards() & (1 << x) == 0 {
                return Err("Carta no disponible".into());
            }
        } else if x >= g.available_actions().len() {
            return Err("Acción no disponible".into());
        }
        g.play(x);
    }
    Ok(())
}
#[wasm_bindgen]
pub struct Engine {
    game: PostFlopGame,
    input: Input,
    iterations: u32,
    done: bool,
    line_errors: Vec<String>,
}
#[wasm_bindgen]
impl Engine {
    #[wasm_bindgen(constructor)]
    pub fn new(config: &str) -> Result<Engine, JsValue> {
        let input: Input = serde_json::from_str(config).map_err(js)?;
        let (game, line_errors) = build(&input).map_err(js)?;
        Ok(Self {
            game,
            input,
            iterations: 0,
            done: false,
            line_errors,
        })
    }
    pub fn step(&mut self, count: u32) -> Result<(), JsValue> {
        if self.done {
            return Err(js("Finalizado"));
        }
        for _ in 0..count {
            solve_step(&self.game, self.iterations);
            self.iterations += 1;
        }
        Ok(())
    }
    pub fn metrics(&self) -> String {
        let cur = compute_current_ev(&self.game);
        let br = compute_mes_ev(&self.game);
        let gain = [(br[0] - cur[0]).max(0.0), (br[1] - cur[1]).max(0.0)];
        let unit = self.input.unit as f32;
        json!({"iterations":self.iterations,"nashConv":(gain[0]+gain[1])/unit,"deviationGains":[gain[0]/unit,gain[1]/unit],"ev":[cur[0]/unit,cur[1]/unit],"bestResponse":[br[0]/unit,br[1]/unit],"memoryBytes":if self.input.compress {self.game.memory_usage().1} else {self.game.memory_usage().0},"compressed":self.input.compress,"combos":[self.game.private_cards(0).len(),self.game.private_cards(1).len()],"locked":!self.input.locked.is_empty(),"lineErrors":self.line_errors}).to_string()
    }
    pub fn finish(&mut self) {
        if !self.done {
            finalize(&mut self.game);
            self.done = true;
        }
    }
    pub fn node(&mut self, path_json: &str) -> Result<String, JsValue> {
        if !self.done {
            return Err(js("Primero finaliza el cálculo"));
        }
        let path: Vec<usize> = serde_json::from_str(path_json).map_err(js)?;
        checked_history(&mut self.game, &path).map_err(js)?;
        let board = self
            .game
            .current_board()
            .into_iter()
            .map(|c| card_to_string(c).unwrap())
            .collect::<Vec<_>>();
        let investments = self.game.total_bet_amount();
        let pot = self.input.pot + (investments[0] + investments[1]) as f64 / self.input.unit;
        if self.game.is_terminal_node() {
            return Ok(json!({"path":path,"board":board,"terminal":true,"pot":pot}).to_string());
        }
        if self.game.is_chance_node() {
            let mask = self.game.possible_cards();
            let cards = (0..52)
                .filter(|c| mask & (1 << c) != 0)
                .map(|c| json!({"id":c,"card":card_to_string(c).unwrap()}))
                .collect::<Vec<_>>();
            return Ok(
                json!({"path":path,"board":board,"chance":true,"cards":cards,"pot":pot})
                    .to_string(),
            );
        }
        self.game.cache_normalized_weights();
        let player = self.game.current_player();
        let actions = self
            .game
            .available_actions()
            .iter()
            .map(|a| action_value(a, self.input.unit))
            .collect::<Vec<_>>();
        let hole = self.game.private_cards(player);
        let weights = self.game.normalized_weights(player);
        let raw = self.game.weights(player);
        let equity = self.game.equity(player);
        let ev = self.game.expected_values_detail(player);
        let strat = self.game.strategy();
        let n = hole.len();
        let mut combos = Vec::new();
        for i in 0..n {
            if weights[i] <= 0.0 {
                continue;
            }
            let (c1, c2) = hole[i];
            let cs = [card_to_string(c1).unwrap(), card_to_string(c2).unwrap()];
            combos.push(json!({"cards":cs,"combo":cs.join(""),"weight":raw[i],"reach":weights[i],"equity":equity[i],"strategy":(0..actions.len()).map(|a|strat[a*n+i]).collect::<Vec<_>>(),"ev":(0..actions.len()).map(|a|ev[a*n+i]as f64/self.input.unit).collect::<Vec<_>>()}));
        }
        // Rango del rival en este nodo (reach normalizado), su equity y su EV.
        let opp = player ^ 1;
        let ohole = self.game.private_cards(opp);
        let oweights = self.game.normalized_weights(opp);
        let oraw = self.game.weights(opp);
        let oequity = self.game.equity(opp);
        let oev = self.game.expected_values(opp);
        let mut opponent = Vec::new();
        for i in 0..ohole.len() {
            if oweights[i] <= 0.0 {
                continue;
            }
            let (c1, c2) = ohole[i];
            let cs = [card_to_string(c1).unwrap(), card_to_string(c2).unwrap()];
            opponent.push(json!({"cards":cs,"weight":oraw[i],"reach":oweights[i],"equity":oequity[i],"ev":oev[i] as f64/self.input.unit}));
        }
        Ok(json!({"path":path,"board":board,"player":player,"actions":actions,"combos":combos,"opponent":opponent,"pot":pot,"investments":[investments[0]as f64/self.input.unit,investments[1]as f64/self.input.unit]}).to_string())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn input() -> Input {
        serde_json::from_value(json!({"board":"2s 4d 6c 8h Td","oop":"AsAh","ip":"KsKh","pot":20,"stack":30,"betSizes":"50%, a","raiseSizes":"2.5x","rakeRate":0.1,"rakeCap":25,"unit":10,"bonus":0,"roundRake":true})).unwrap()
    }
    #[test]
    fn winner_rake() {
        let i = input();
        let (mut g, _) = build(&i).unwrap();
        for t in 0..200 {
            solve_step(&g, t);
        }
        let v = compute_current_ev(&g);
        assert!((v[0] / 10.0 - 8.0).abs() < 0.02);
        assert!((v[1] / 10.0 + 10.0).abs() < 0.02);
        assert!(compute_exploitability(&g) < 0.05);
        finalize(&mut g);
        g.cache_normalized_weights();
        assert!((g.expected_values(0)[0] / 10.0 - 18.0).abs() < 0.02);
    }
    #[test]
    fn bonus_excluded() {
        let mut i = input();
        i.bonus = 10.0;
        let (g, _) = build(&i).unwrap();
        for t in 0..200 {
            solve_step(&g, t);
        }
        let v = compute_current_ev(&g);
        assert!((v[0] / 10.0 - 9.0).abs() < 0.02);
    }
    fn turn_input(compress: bool) -> Input {
        serde_json::from_value(json!({"board":"Ks 3s 9d 3c","oop":"KK,QQ,99,AKs,AJs,ATs,A5s","ip":"KQs,KJs,QJs,JJ,TT,98s","pot":14,"stack":94,"betSizes":"50%, a","raiseSizes":"2.5x","rakeRate":0.1,"rakeCap":25,"unit":10,"bonus":0,"roundRake":true,"compress":compress})).unwrap()
    }
    fn solved(i: &Input, n: u32) -> PostFlopGame {
        let (mut g, errs) = build(i).unwrap();
        assert!(errs.is_empty());
        for t in 0..n {
            solve_step(&g, t);
        }
        finalize(&mut g);
        g
    }
    #[test]
    fn compression_matches_uncompressed_within_tolerance() {
        let a = solved(&turn_input(false), 1000);
        let b = solved(&turn_input(true), 1000);
        let (ua, ca) = a.memory_usage();
        assert!(ca < ua);
        let (mut a, mut b) = (a, b);
        a.cache_normalized_weights();
        b.cache_normalized_weights();
        let (ea, eb) = (a.expected_values(0), b.expected_values(0));
        let max_ev = ea.iter().zip(eb.iter()).map(|(x, y)| (x - y).abs()).fold(0.0f32, f32::max) / 10.0;
        let (sa, sb) = (a.strategy(), b.strategy());
        let max_s = sa.iter().zip(sb.iter()).map(|(x, y)| (x - y).abs()).fold(0.0f32, f32::max);
        let (xa, xb) = (compute_exploitability(&a) / 10.0, compute_exploitability(&b) / 10.0);
        println!("memoria {} → {} bytes; max ΔEV {:.4} bb; max Δfrecuencia {:.4}; explotabilidad {:.4} vs {:.4} bb", ua, ca, max_ev, max_s, xa, xb);
        // Tolerancias documentadas en docs/ENGINE_COMPRESSION.md: ΔEV por combo
        // < 1 % del bote inicial (14 bb) y explotabilidades del mismo orden.
        assert!(max_ev < 0.14, "ΔEV {max_ev}");
        assert!(max_s < 0.05, "Δfrecuencia {max_s}");
        assert!(xa < 0.07 && xb < 0.07, "explotabilidad {xa} / {xb}");
    }
    #[test]
    fn compressed_turn_long_run_stays_finite() {
        let i: Input = serde_json::from_value(json!({"board":"Ks 3s 9d 3c","oop":"KK,QQ,99,AKs,AJs,ATs","ip":"KQs,KJs,QJs,JJ,TT","pot":14,"stack":94,"betSizes":"50%, a","raiseSizes":"2.5x","rakeRate":0.1,"rakeCap":25,"unit":10,"bonus":0,"roundRake":true,"compress":true})).unwrap();
        let (mut g, _) = build(&i).unwrap();
        for t in 0..300 {
            solve_step(&g, t);
        }
        finalize(&mut g);
        g.cache_normalized_weights();
        assert!(g.expected_values(0).iter().all(|x| x.is_finite()));
    }
    #[test]
    fn added_lines_tolerate_existing_and_report_invalid() {
        let mut i = turn_input(false);
        // X B70 existe (50 % de 14 bb = 7 bb = 70 céntimos); B33 es nueva; B9999 inválida.
        i.added_lines = vec![vec!["X".into(), "B70".into()], vec!["B33".into()], vec!["B9999".into()]];
        let (g, errs) = build(&i).unwrap();
        assert_eq!(errs.len(), 1, "{:?}", errs);
        assert!(errs[0].starts_with("B9999"));
        let acts = g.available_actions();
        assert!(acts.contains(&Action::Bet(33)));
    }
    #[test]
    fn estimate_reports_both_modes() {
        let r: Value = serde_json::from_str(&estimate(&serde_json::to_string(&json!({"board":"Ks 3s 9d 3c","oop":"KK,QQ","ip":"JJ,TT","pot":14,"stack":94,"betSizes":"50%","raiseSizes":"","rakeRate":0.1,"rakeCap":25,"unit":10,"bonus":0})).unwrap()).unwrap()).unwrap();
        assert!(r["compressed"].as_u64().unwrap() < r["uncompressed"].as_u64().unwrap());
    }
}
