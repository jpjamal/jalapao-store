from rest_framework.pagination import PageNumberPagination


class SizedPagination(PageNumberPagination):
    """Paginação com tamanho escolhido pela tela (`page_size`), até 100 por página (spec 047). Sem o parâmetro, as
    mesmas 100 de sempre: quem já chama a rota não muda."""

    page_size = 100
    page_size_query_param = "page_size"
    max_page_size = 100
