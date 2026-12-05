
function createBookCard(book) {
   const card = document.createElement("div");
   card.className = "book";

   const title = document.createElement("h3");
   title.textContent = book.Title;

   const author = document.createElement("p");
   author.textContent = "Author: " + (book.Name || "Unknown");

   const subject = document.createElement("p");
   subject.textContent = "Subject: " + (book.Subject || "Not specified");

   const availability = document.createElement("p");
   availability.textContent = book.checked_out
      ? "Availability: Checked Out"
      : "Availability: Available";

   const actions = document.createElement("div");
   actions.className = "book-actions";

   const checkoutButton = document.createElement("button");
   checkoutButton.textContent = "Check Out";
   checkoutButton.className = "btn btn-primary";
   checkoutButton.disabled = Boolean(book.checked_out);
   checkoutButton.onclick = function() {
      checkoutBook(book.ID);
   };

   const favoriteButton = document.createElement("button");
   favoriteButton.type = "button";
   favoriteButton.className = "favorite-button";
   favoriteButton.textContent = book.is_favorite ? "Remove Favorite" : "Add to Favorites";
   favoriteButton.setAttribute("aria-pressed", String(Boolean(book.is_favorite)));
   favoriteButton.onclick = function() {
      toggleFavorite(book.ID, Boolean(book.is_favorite));
   };

   actions.appendChild(checkoutButton);
   actions.appendChild(favoriteButton);
   card.appendChild(title);
   card.appendChild(author);
   card.appendChild(subject);
   card.appendChild(availability);
   card.appendChild(actions);
   return card;
}

async function searchBooks() {
   const searchText = document.getElementById("searchInput").value.trim();
   const subject = document.getElementById("subjectFilter").value.trim();
   const params = new URLSearchParams({ search: searchText, subject: subject });
   const container = document.getElementById("bookResults");
   const noResults = document.getElementById("noResults");

   try {
      const response = await fetch("/api/books?" + params.toString());
      if (!response.ok) {
         throw new Error("Book search failed with status " + response.status);
      }

      const books = await response.json();
      container.innerHTML = "";
      books.forEach(function(book) {
         container.appendChild(createBookCard(book));
      });

      if (books.length === 0) {
         noResults.textContent = "No books found. Try a different title, author, or subject.";
         noResults.style.display = "block";
      } else {
         noResults.style.display = "none";
      }
   } catch (error) {
      console.error(error);
      noResults.textContent = "Unable to load books. Please try again.";
      noResults.style.display = "block";
   }
}

async function loadFavorites() {
   const container = document.getElementById("favoriteResults");
   const status = document.getElementById("favoritesStatus");

   try {
      const response = await fetch("/api/favorites");
      if (!response.ok) {
         throw new Error("Loading favorites failed with status " + response.status);
      }

      const favorites = await response.json();
      container.innerHTML = "";
      favorites.forEach(function(book) {
         container.appendChild(createBookCard(book));
      });
      status.textContent = favorites.length ? "" : "You have not saved any favorites yet.";
   } catch (error) {
      console.error(error);
      status.textContent = "Unable to load favorites. Please try again.";
   }
}

async function toggleFavorite(bookId, isFavorite) {
   try {
      const response = await fetch(
         isFavorite ? "/api/favorites/" + encodeURIComponent(bookId) : "/api/favorites",
         {
            method: isFavorite ? "DELETE" : "POST",
            headers: { "Content-Type": "application/json" },
            body: isFavorite ? undefined : JSON.stringify({ book_id: bookId })
         }
      );
      if (!response.ok) {
         throw new Error("Updating favorite failed with status " + response.status);
      }

      await refreshBookLists();
   } catch (error) {
      console.error(error);
      alert("Unable to update favorites. Please try again.");
   }
}

const bookSearchForm = document.getElementById("bookSearchForm");
if (bookSearchForm) {
   bookSearchForm.addEventListener("submit", function(event) {
      event.preventDefault();
      searchBooks();
   });

   document.getElementById("subjectFilter").addEventListener("keydown", function(event) {
      if (event.key === "Enter") {
         event.preventDefault();
         searchBooks();
      }
   });

}

if (document.getElementById("favoriteResults")) {
   loadFavorites();
}

async function refreshBookLists() {
   const refreshes = [];
   if (document.getElementById("bookResults")) {
      refreshes.push(searchBooks());
   }
   if (document.getElementById("favoriteResults")) {
      refreshes.push(loadFavorites());
   }
   await Promise.all(refreshes);
}

// Handle book checkout
async function checkoutBook(bookId) {
   let confirmCheckout = confirm("Are you sure?");

   if(!confirmCheckout){
      return;
   }

   let response = await fetch("/api/checkout", {
      method: "POST",
      headers:{
         "Content-Type": "application/json"
      },
      body: JSON.stringify({
         book_id: bookId
      })
   });

   if(response.ok){
      alert("Book checked out successfully");
      await refreshBookLists();
   }
   else{
      alert("Unable to check out book");
   }
}

async function loadDashboard() {
   let response = await fetch("/api/my-books");
   let books = await response.json();

   let table = document.getElementById("checkedOutBooks");

   table.innerHTML = "";

   books.forEach(function(book) {
      let row = document.createElement("tr");

      let title = document.createElement("td");
      title.textContent = book.Title;

      let checkoutDate = document.createElement("td");
      checkoutDate.textContent = formatDate(book.checkout_date);

      let dueDate = document.createElement("td");
      dueDate.textContent = formatDate(book.due_date);

      let daysUntilDue = document.createElement("td");
      daysUntilDue.textContent = book.days_remaining ?? "N/A";

      row.appendChild(title);
      row.appendChild(checkoutDate);
      row.appendChild(dueDate);
      row.appendChild(daysUntilDue);
      let returnCell = document.createElement("td");

      let returnButton = document.createElement("button");
      returnButton.textContent = "Return";
      returnButton.className = "btn btn-success";

      returnButton.onclick = function() {
         returnBook(book.ID);
      };

      returnCell.appendChild(returnButton);
      row.appendChild(returnCell);

      table.appendChild(row);
   });
}

function formatDate(date) {
   if (!date) {
      return "N/A";
   }

   return new Date(date).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC"
   });
}

async function returnBook(bookId) {
   let confirmReturn = confirm("Are you sure you want to return the book?");

   if (!confirmReturn) {
      return;
   }

   let response = await fetch("/api/return", {
      method: "POST",
      headers: {
         "Content-Type": "application/json"
      },
      body: JSON.stringify({
         book_id: bookId
      })
   });

   if (response.ok) {
      alert("Book returned successfully!");
      await loadDashboard();
   } else {
      alert("Unable to return book.");
   }
}
