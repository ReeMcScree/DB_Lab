from flask import Flask, send_from_directory, request, redirect, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
import secrets
import pymysql

app = Flask(__name__, static_folder=".", static_url_path="")
app.secret_key = secrets.token_hex(32)

def get_connection():
   return pymysql.connect(
      host="localhost",
      user="root",
      password="",
      database="books_minilab"
   )

@app.route("/")
@app.route("/index.html")
def home():
   if "username" not in session:
      return redirect("/sign-in.html")

   return send_from_directory(".", "index.html")

@app.route("/checkout.html")
def checkout():
   if "username" not in session:
      return redirect("/sign-in.html")

   return send_from_directory(".", "checkout.html")

@app.route("/favorites.html")
def favorites():
   if "username" not in session:
      return redirect("/sign-in.html")

   return send_from_directory(".", "favorites.html")

@app.route("/test-db")
def test_db():
   connection = get_connection()
   connection.close()
   return "Database connection successful!"

@app.route("/register", methods=["POST"])
def register():
   first_name = request.form["firstName"]
   last_name = request.form["lastName"]
   email = request.form["email"]
   username = request.form["username"]
   password = request.form["password"]
   confirm_password = request.form["confirm_password"]

   if(password != confirm_password):
      return "Passwords do not match", 400

   password_hash = generate_password_hash(password)

   connection = get_connection()
   cursor = connection.cursor()

   sql="""
      INSERT INTO users
      (username, first_name, last_name, email, password)
      VALUES(%s, %s, %s, %s, %s)
   """

   try:
      cursor.execute(sql, (
         username,
         first_name,
         last_name,
         email,
         password_hash
      ))


      connection.commit()
   except pymysql.err.IntegrityError:
      return "Username or email already exists", 409

   finally:
      cursor.close()
      connection.close()

   return redirect("/sign-in.html")

@app.route("/login", methods=["POST"])
def login():
   username = request.form["username"]
   password = request.form["password"]

   connection = get_connection()
   cursor = connection.cursor()

   sql = """
      SELECT password
      FROM users
      WHERE username = %s
   """

   cursor.execute(sql, (username,))

   user = cursor.fetchone()
   cursor.close()
   connection.close()

   if user is None:
      return "Invalid username or password", 401

   if not check_password_hash(user[0], password):
      return "Invalid username or password", 401

   session["username"] = username

   return redirect("/")

@app.route("/logout", methods=["POST"])
def logout():
   session.clear()
   return redirect("/sign-in.html")

@app.route("/api/books")
def get_books():
   if "username" not in session:
      return "Unauthorized", 401

   search = "%" + request.args.get("search", "").strip() + "%"
   subject = request.args.get("subject", "").strip()
   subject_pattern = "%" + subject + "%"
   username = session["username"]

   connection = get_connection()
   cursor = connection.cursor(pymysql.cursors.DictCursor)

   sql = """
      SELECT works.ID, works.Title, works.Subject,
         authors.Name, works.checked_out,
         EXISTS(
            SELECT 1 FROM favorites
            WHERE favorites.username = %s AND favorites.book_id = works.ID
         ) AS is_favorite
      FROM works
      LEFT JOIN authors ON works.Author_ID = authors.ID
      WHERE (works.Title LIKE %s OR authors.Name LIKE %s OR works.Subject LIKE %s)
      AND (%s = '' OR works.Subject LIKE %s)
      ORDER BY works.Title
      LIMIT 100
   """

   cursor.execute(sql, (username, search, search, search, subject, subject_pattern))
   books = cursor.fetchall()

   cursor.close()
   connection.close()

   return jsonify(books)

@app.route("/api/favorites", methods=["GET"])
def get_favorites():
   if "username" not in session:
      return "Unauthorized", 401

   connection = get_connection()
   cursor = connection.cursor(pymysql.cursors.DictCursor)

   sql = """
      SELECT works.ID, works.Title, works.Subject,
             authors.Name, works.checked_out, TRUE AS is_favorite
      FROM favorites
      JOIN works ON favorites.book_id = works.ID
      LEFT JOIN authors ON works.Author_ID = authors.ID
      WHERE favorites.username = %s
      ORDER BY favorites.created_at DESC, works.Title
   """

   try:
      cursor.execute(sql, (session["username"],))
      favorites = cursor.fetchall()
   finally:
      cursor.close()
      connection.close()

   return jsonify(favorites)

@app.route("/api/favorites", methods=["POST"])
def add_favorite():
   if "username" not in session:
      return "Unauthorized", 401

   data = request.get_json(silent=True)
   book_id = data.get("book_id") if isinstance(data, dict) else None
   if not isinstance(book_id, str) or not book_id.strip():
      return "A valid book_id is required", 400
   book_id = book_id.strip()

   connection = get_connection()
   cursor = connection.cursor()

   try:
      cursor.execute("SELECT ID FROM works WHERE ID = %s", (book_id,))
      if cursor.fetchone() is None:
         return "Book not found", 404

      cursor.execute(
         "INSERT IGNORE INTO favorites (username, book_id) VALUES (%s, %s)",
         (session["username"], book_id)
      )
      connection.commit()
   finally:
      cursor.close()
      connection.close()

   return jsonify({"success": True})

@app.route("/api/favorites/<string:book_id>", methods=["DELETE"])
def remove_favorite(book_id):
   if "username" not in session:
      return "Unauthorized", 401

   connection = get_connection()
   cursor = connection.cursor()

   try:
      cursor.execute(
         "DELETE FROM favorites WHERE username = %s AND book_id = %s",
         (session["username"], book_id)
      )
      connection.commit()
   finally:
      cursor.close()
      connection.close()

   return jsonify({"success": True})

@app.route("/api/checkout", methods=["POST"])
def checkout_book():
   if "username" not in session:
      return "Unauthorized", 401

   book_id = request.json["book_id"]
   username = session["username"]

   connection = get_connection()
   cursor = connection.cursor()

   sql = """
      UPDATE works
      SET checked_out = 1,
      checked_out_by = %s,
      checkout_date = CURRENT_DATE,
      due_date = DATE_ADD(CURRENT_DATE, INTERVAL 1 MONTH)
      WHERE ID = %s AND checked_out = 0
   """

   cursor.execute(sql, (username, book_id))
   updated = cursor.rowcount

   connection.commit()
   cursor.close()
   connection.close()

   if updated == 0:
      return "Book unavailable", 409

   return jsonify({"success": True})

@app.route("/api/my-books")
def get_my_books():
   if "username" not in session:
      return "Unaithorized", 401

   username = session["username"]

   connection = get_connection()
   cursor = connection.cursor(pymysql.cursors.DictCursor)

   sql = """
      SELECT works.ID, works.Title, works.Subject,
             authors.Name, works.checkout_date,
             works.due_date,
             DATEDIFF(works.due_date, CURRENT_DATE) AS days_remaining
      FROM works
      LEFT JOIN authors ON works.Author_ID = authors.ID
      WHERE works.checked_out_by = %s
      AND works.checked_out = 1
   """

   cursor.execute(sql, (username,))
   books = cursor.fetchall()

   cursor.close()
   connection.close()

   return jsonify(books)

@app.route("/api/return", methods=["POST"])
def return_book():
   if "username" not in session:
      return "Unauthorized", 401

   book_id = request.json["book_id"]
   username = session["username"]

   connection = get_connection()
   cursor = connection.cursor()

   sql = """
      UPDATE works
      SET checked_out = 0,
          checked_out_by = NULL,
          checkout_date = NULL,
          due_date = NULL
      WHERE ID = %s AND checked_out_by = %s
   """

   cursor.execute(sql, (book_id, username))
   updated = cursor.rowcount

   connection.commit()
   cursor.close()
   connection.close()

   if updated == 0:
      return "Unable to return book", 409

   return jsonify({"success": True})


if __name__ == "__main__":
   app.run(debug=True)


if __name__ == "__main__":
   app.run(debug=True)