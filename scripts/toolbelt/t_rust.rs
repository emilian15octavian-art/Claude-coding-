use actix_web::{test, web, App};
use serde::{Deserialize, Serialize};
#[derive(Serialize, Deserialize)]
struct N { n: u32 }
#[tokio::main]
async fn main() {
    let app = test::init_service(App::new().route("/", web::get().to(|| async { web::Json(N { n: 42 }) }))).await;
    let r: N = test::call_and_read_body_json(&app, test::TestRequest::get().uri("/").to_request()).await;
    println!("{}", r.n);
}
