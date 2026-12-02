
async function searchBooks() {
    let searchText = document.getElementById("searchInput").value;

    let response = await fetch("/api/books?search=" + encodeURIComponent(searchText));

    let books = await response.json();

    console.log(books);

    let container = document.getElementById("bookResults");

    container.innerHTML = "";

    books.forEach(function(book){
      let card = document.createElement("div")
      card.className = "book";

      let title = document.createElement("h3");
      title.textContent = book.Title;

      let author = document.createElement("p");
      author.textContent = "Author: " + book.Name;

      let category = document.createElement("p");
      category.textContent = "Category: " + book.Subject;

      let availability = document.createElement("p");

      if (book.checked_out) {
         availability.textContent = "Availability: Checked Out";
      } else {
         availability.textContent = "Availability: Available";
      }

      card.appendChild(title);
      card.appendChild(author);
      card.appendChild(category);
      card.appendChild(availability);

      // Checkout button
      let checkoutButton = document.createElement("button");
      checkoutButton.textContent = "Check Out";
      checkoutButton.className = "btn btn-primary";

      checkoutButton.disabled = Boolean(book.checked_out);

      checkoutButton.onclick = function(){
         checkoutBook(book.ID);
      };
      card.appendChild(checkoutButton);

      container.appendChild(card);
    });

    filterBooks();
}

function filterBooks() {

    // Get the text entered in the search box
    let searchText = document.getElementById("searchInput")
        .value.toLowerCase().trim();

    // Get the selected category
    let selectedCategory = document.getElementById("categoryFilter")
        .value.toLowerCase();

    // Get all book cards
    let books = document.querySelectorAll(".book");

    // Count matching books
    let visibleCount = 0;

    books.forEach(function(book) {

        let bookInformation = book.textContent.toLowerCase();

        // Check whether the book matches the search
        let matchesSearch = bookInformation.includes(searchText);

        // Check whether the category matches
        let matchesCategory =
            selectedCategory === "all" ||
            bookInformation.includes("category: " + selectedCategory);

        // Show books matching both conditions
        if (matchesSearch && matchesCategory) {
            book.style.display = "block";
            visibleCount++;
        } else {
            book.style.display = "none";
        }
    });

    // Show a message when no matching books are found
    let noResults = document.getElementById("noResults");

    if (noResults) {
        if (visibleCount === 0) {
            noResults.style.display = "block";
        } else {
            noResults.style.display = "none";
        }
    }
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
      await searchBooks();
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
